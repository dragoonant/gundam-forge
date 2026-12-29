import { useCallback, useEffect, useState } from 'react';
import { CARDS } from '../data/cards.ts';
import { TOKENS } from '../data/tokens.ts';
import type { GameState, LogEvent, Seat } from '../engine/types.ts';

/**
 * The engine resolves an attack, its block and its damage in one step. Shown like that, everything happens at
 * once and nothing can be followed. This module splits each engine update into beats that are shown in order:
 *   attack (cut-in video + arrow) -> block (arrow bends to the Blocker) -> play (card notice with its targets,
 *   while the targets are still on the board) -> settle (damage, explosions, the new board).
 * It only decides what is shown when; the engine state itself is never changed.
 */

export type PlaySpeed = 'full' | 'quick' | 'instant';
export type FxZone = 'unit' | 'base' | 'shield' | 'player' | 'hand' | 'trash' | 'resources';

export interface NoticeTarget {
  seat: Seat;
  zone: FxZone;
  slotIndex?: number;
  cardId?: string;
  label: string;
  /** What happened to this target, e.g. "2 dmg (1/3 HP)". */
  effect?: string;
}

export interface PlayNotice {
  cardId: string;
  actorLabel: string;
  actionKind: string;
  outcome: string;
  accent: string;
  targets: NoticeTarget[];
  complex: boolean;
  recap?: { kicker: string; text: string };
}

export interface Beat {
  kind: 'attack' | 'block' | 'play' | 'settle';
  state: GameState;
  notices: PlayNotice[];
}

const VIOLET = '#c084fc';
const ROSE = '#fb7185';
const CYAN = '#38bdf8';
const GOLD = '#facc15';
const ORANGE = '#f97316';

export function cardName(id?: string): string {
  if (!id) return '';
  return CARDS[id]?.name ?? TOKENS[id]?.name ?? id;
}

const lastSeq = (s: GameState): number => s.log[s.log.length - 1]?.seq ?? 0;

/** Events that say what a card did to something on the board. */
const RESULT_TYPES = new Set<LogEvent['type']>([
  'BUFF_STAT',
  'DAMAGE_UNIT',
  'DAMAGE_BASE',
  'REST_UNIT',
  'ACTIVE_UNIT',
  'UNIT_BOUNCE',
  'UNIT_DESTROY',
  'UNIT_RECOVER',
  'SHIELD_BREAK',
]);

/** Events that put a card in front of the players. */
const PLAY_TYPES = new Set<LogEvent['type']>([
  'COMMAND_PLAY',
  'BURST_TRIGGER',
  'UNIT_DEPLOY',
  'BASE_DEPLOY',
  'PILOT_PAIR',
  'ABILITY_ACTIVATE',
]);

const isEffectDamage = (e: LogEvent): boolean =>
  (e.type === 'DAMAGE_UNIT' && (e.amount ?? 0) > 0 && !(e.detail ?? '').includes('battle')) ||
  (e.type === 'SHIELD_BREAK' && Boolean(e.via && CARDS[e.via]));

function sourceCard(e: LogEvent): string | undefined {
  const src = e.sourceCardId ?? (e.via && CARDS[e.via] ? e.via : undefined);
  return src && CARDS[src] ? src : undefined;
}

function targetsOf(events: LogEvent[]): NoticeTarget[] {
  const byKey = new Map<string, NoticeTarget>();
  for (const e of events) {
    const seat = e.targetSeat ?? e.seat;
    const zone: FxZone =
      e.targetZone ?? (e.type === 'DAMAGE_BASE' ? 'base' : e.type === 'ACTIVE_UNIT' && e.unitUid === undefined ? 'resources' : 'unit');
    const slotIndex = e.targetSlotIndex ?? e.slotIndex;
    const key = `${seat}-${zone}-${slotIndex ?? 'x'}`;
    const effect =
      e.type === 'UNIT_DESTROY'
        ? 'Destroyed'
        : e.type === 'UNIT_BOUNCE'
          ? 'Returned to hand'
          : e.type === 'SHIELD_BREAK'
            ? 'Shield broken'
            : e.type === 'REST_UNIT'
              ? 'Rested'
              : e.type === 'ACTIVE_UNIT'
                ? 'Set active'
                : e.type === 'DAMAGE_BASE'
                  ? `${e.amount ?? 0} dmg`
                  : e.detail;
    const seen = byKey.get(key);
    if (seen) {
      if (effect) seen.effect = seen.effect ? `${seen.effect} • ${effect}` : effect;
      continue;
    }
    // A broken Shield reveals its card, but the target was the Shield, not that card
    const cardId = zone === 'shield' || zone === 'player' || zone === 'resources' ? undefined : e.targetCardId ?? e.cardId;
    byKey.set(key, {
      seat,
      zone,
      slotIndex: zone === 'unit' ? slotIndex : undefined,
      cardId,
      label: cardName(cardId) || (zone === 'base' ? 'Base' : zone === 'resources' ? 'Resource' : 'Shields'),
      effect,
    });
  }
  return [...byKey.values()];
}

/**
 * Center-screen notices for a run of events (PLAN D11): every Command and Burst from either side, every damage
 * effect, and enemy plays. The player's own other effects stay small on-board callouts.
 */
export function buildNotices(events: LogEvent[], humanSeat: Seat): PlayNotice[] {
  const bySource = new Map<string, LogEvent[]>();
  /** Which card effect last hurt each Unit: the engine does not repeat it on the destruction that follows. */
  const hurtBy = new Map<string, string>();
  for (const e of events) {
    const inBattle = e.type === 'DAMAGE_UNIT' && (e.detail ?? '').includes('battle');
    const src = sourceCard(e) ?? (e.type === 'UNIT_DESTROY' && e.unitUid ? hurtBy.get(e.unitUid) : undefined);
    if (e.type === 'DAMAGE_UNIT' && e.unitUid) {
      if (src && !inBattle) hurtBy.set(e.unitUid, src);
      else hurtBy.delete(e.unitUid);
    }
    // The attack itself is shown by the arrow; only what a card effect did belongs in a notice
    if (!src || !RESULT_TYPES.has(e.type) || inBattle) continue;
    bySource.set(src, [...(bySource.get(src) ?? []), e]);
  }
  const say = (evs: LogEvent[]) => evs.map(e => e.detail ?? e.message).join(' • ');
  const out: PlayNotice[] = [];
  const handled = new Set<string>();

  for (const e of events) {
    if (!e.cardId) continue;
    const id = e.cardId;
    const mine = e.seat === humanSeat;
    const actorLabel = mine ? 'YOUR PLAY' : 'ENEMY PLAY';
    const results = bySource.get(id) ?? [];
    const slotTarget = (zone: FxZone, label: string, cardId?: string): NoticeTarget => ({
      seat: e.seat,
      zone,
      slotIndex: e.slotIndex ?? e.targetSlotIndex,
      label,
      cardId,
    });

    if (e.type === 'COMMAND_PLAY') {
      handled.add(id);
      const outcome = results.length > 0 ? say(results) : e.detail ?? CARDS[id]?.summary ?? 'Command resolved.';
      out.push({
        cardId: id,
        actorLabel,
        actionKind: 'COMMAND PLAYED',
        outcome,
        accent: VIOLET,
        targets: targetsOf(results),
        complex: true,
        recap: { kicker: 'COMMAND', text: `${cardName(id)}: ${outcome}` },
      });
    } else if (e.type === 'BURST_TRIGGER') {
      handled.add(id);
      out.push({
        cardId: id,
        actorLabel: mine ? 'YOUR SHIELD BURST' : 'ENEMY SHIELD BURST',
        actionKind: 'SHIELD BURST!',
        outcome: results.length > 0 ? say(results) : CARDS[id]?.summary ?? e.message,
        accent: CYAN,
        targets: targetsOf(results),
        complex: true,
        recap: { kicker: 'SHIELD BURST', text: `${cardName(id)} activated!` },
      });
    } else if (mine) {
      continue;
    } else if (e.type === 'UNIT_DEPLOY' || e.type === 'TOKEN_DEPLOY') {
      const dmg = results.filter(isEffectDamage);
      if (dmg.length > 0) {
        handled.add(id);
        const outcome = say(dmg);
        out.push({
          cardId: id,
          actorLabel,
          actionKind: 'DEPLOY & DAMAGE EFFECT',
          outcome,
          accent: ROSE,
          targets: targetsOf(dmg),
          complex: true,
          recap: { kicker: 'DAMAGE EFFECT', text: `${cardName(id)} → ${outcome}` },
        });
      } else {
        out.push({
          cardId: id,
          actorLabel,
          actionKind: 'UNIT DEPLOYED',
          outcome: e.message,
          accent: ROSE,
          targets: [slotTarget('unit', `Slot E${(e.slotIndex ?? 0) + 1}`)],
          complex: Boolean(CARDS[id]?.summary),
        });
      }
    } else if (e.type === 'BASE_DEPLOY') {
      out.push({
        cardId: id,
        actorLabel,
        actionKind: 'BASE DEPLOYED',
        outcome: e.message,
        accent: CYAN,
        targets: [slotTarget('base', 'Enemy Base')],
        complex: true,
        recap: { kicker: 'BASE DEPLOYED', text: `${cardName(id)} deployed` },
      });
    } else if (e.type === 'PILOT_PAIR' || e.type === 'LINK_ACTIVATE') {
      const link = e.type === 'LINK_ACTIVATE';
      out.push({
        cardId: id,
        actorLabel,
        actionKind: link ? 'LINK UNIT ACTIVATED!' : 'PILOT PAIRED',
        outcome: e.detail ?? e.message,
        accent: GOLD,
        targets: [slotTarget('unit', cardName(e.targetCardId) || 'Unit', e.targetCardId)],
        complex: true,
        recap: { kicker: link ? 'LINK ACTIVATED' : 'PILOT PAIRED', text: `${cardName(id)} → ${cardName(e.targetCardId)}` },
      });
    } else if (e.type === 'ABILITY_ACTIVATE') {
      handled.add(id);
      const outcome = results.length > 0 ? say(results) : e.detail ?? e.message;
      out.push({
        cardId: id,
        actorLabel,
        actionKind: 'ABILITY ACTIVATED',
        outcome,
        accent: GOLD,
        targets:
          results.length > 0 ? targetsOf(results) : [slotTarget(e.targetZone === 'base' ? 'base' : 'unit', cardName(id), id)],
        complex: true,
      });
    }
  }

  // Effects whose card was not itself just played: damage pings from Units, Pilots and Bases, late Command results
  for (const [id, evs] of bySource) {
    if (handled.has(id)) continue;
    const isCommand = CARDS[id].type === 'COMMAND';
    const shown = isCommand ? evs : evs.filter(isEffectDamage);
    if (shown.length === 0) continue;
    const first = shown[0];
    const friendly = first.type === 'BUFF_STAT' && (first.amount ?? 1) > 0;
    const victim = first.targetSeat ?? first.seat;
    const actor = friendly ? victim : victim === 0 ? 1 : 0;
    const outcome = say(shown);
    const kind = isCommand ? 'COMMAND RESOLVED' : 'DAMAGE EFFECT';
    out.push({
      cardId: id,
      actorLabel: actor === humanSeat ? 'YOUR PLAY' : 'ENEMY PLAY',
      actionKind: kind,
      outcome,
      accent: isCommand ? VIOLET : ORANGE,
      targets: targetsOf(shown),
      complex: true,
      recap: { kicker: kind, text: `${cardName(id)} → ${outcome}` },
    });
  }
  return out;
}

/** True while the player of a card is still choosing its target: announce it once the answer is known. */
function awaitingOwnTarget(events: LogEvent[], next: GameState): boolean {
  const p = next.pending;
  if (!p?.sourceCardId || next.winner !== null) return false;
  return events.some(e => PLAY_TYPES.has(e.type) && e.cardId === p.sourceCardId && e.seat === p.seat);
}

/** The old board, minus the cards and Resources that were just spent on the play being announced. */
function duringPlay(base: GameState, next: GameState): GameState {
  const players = base.players.map((p, i) => {
    const kept = new Set(next.players[i].hand.map(c => c.uid));
    return { ...p, hand: p.hand.filter(c => kept.has(c.uid)), resources: next.players[i].resources };
  }) as GameState['players'];
  return { ...base, players, pending: null };
}

function withRested(s: GameState, seat: Seat, uid?: string): GameState['players'] {
  return s.players.map((p, i) =>
    i === seat ? { ...p, units: p.units.map(u => (u.uid === uid ? { ...u, rested: true } : u)) } : p
  ) as GameState['players'];
}

/** Splits one engine update into the beats to show. `held` carries events of a card whose target is not chosen yet. */
export function planBeats(
  prev: GameState,
  next: GameState,
  held: LogEvent[],
  humanSeat: Seat
): { beats: Beat[]; held: LogEvent[] } {
  const from = lastSeq(prev);
  const fresh = next.log.filter(e => e.seq > from);
  const beats: Beat[] = [];
  let base = prev;
  const upTo = (e: LogEvent) => next.log.filter(x => x.seq <= e.seq);

  const attack = fresh.find(e => e.type === 'ATTACK_DECLARE' && e.unitUid);
  if (attack) {
    const defenderSeat: Seat = attack.targetSeat ?? (attack.seat === 0 ? 1 : 0);
    base = {
      ...base,
      pending: null,
      log: upTo(attack),
      players: withRested(base, attack.seat, attack.unitUid),
      battle: {
        attackerSeat: attack.seat,
        attackerUid: attack.unitUid!,
        defenderSeat,
        target: attack.targetUid ? { kind: 'unit', unitUid: attack.targetUid } : { kind: 'player' },
        blockedByUid: null,
        actionPrioritySeat: defenderSeat,
        consecutivePasses: 0,
        damageOnly: false,
      },
    };
    beats.push({ kind: 'attack', state: base, notices: [] });
  }

  const block = fresh.find(e => e.type === 'BLOCK_DECLARE' && e.unitUid);
  if (block && base.battle) {
    base = {
      ...base,
      phase: 'battle_block',
      pending: null,
      log: upTo(block),
      players: withRested(base, block.seat, block.unitUid),
      battle: { ...base.battle, blockedByUid: block.unitUid!, target: { kind: 'unit', unitUid: block.unitUid! } },
    };
    beats.push({ kind: 'block', state: base, notices: [] });
  }

  const announce = [...held, ...fresh];
  if (awaitingOwnTarget(announce, next)) {
    beats.push({ kind: 'settle', state: next, notices: [] });
    return { beats, held: announce };
  }
  const notices = buildNotices(announce, humanSeat);
  if (notices.length > 0) beats.push({ kind: 'play', state: duringPlay(base, next), notices });
  beats.push({ kind: 'settle', state: next, notices: [] });
  return { beats, held: [] };
}

/** A different match, or an earlier point of the same one: nothing to animate from. */
function isUnrelated(prev: GameState, next: GameState): boolean {
  if (prev.seed !== next.seed || lastSeq(next) < lastSeq(prev)) return true;
  const mark = prev.log[prev.log.length - 1];
  if (!mark) return false;
  const same = next.log.find(e => e.seq === mark.seq);
  return !same || same.message !== mark.message;
}

/** How long each beat stays up, in ms. A play beat has no clock: it ends when its notices have been read or skipped. */
export function beatMs(kind: Beat['kind'], speed: PlaySpeed, impact = false): number {
  const quick = speed === 'quick';
  if (kind === 'attack') return quick ? 1900 : 3000;
  if (kind === 'block') return quick ? 900 : 1500;
  return impact ? (quick ? 600 : 1000) : 0;
}

export interface Stage {
  /** The state to draw. Lags behind the real one while its events are being shown. */
  shown: GameState | null;
  beat: Beat | null;
  /** The AI must wait. */
  busy: boolean;
  /** The human cannot act yet, because the board on screen is not the real one. */
  behind: boolean;
  advance: () => void;
}

interface StageMemory {
  live: GameState | null;
  shown: GameState | null;
  beat: Beat | null;
  /** The beat now on screen lands an attack or a played card, so its impact deserves a moment. */
  impact: boolean;
  queue: Beat[];
  held: LogEvent[];
}

function stepForward(m: StageMemory): StageMemory {
  const [beat, ...queue] = m.queue;
  if (!beat) return { ...m, beat: null, impact: false };
  const after = beat.state.battle;
  const lands = m.beat?.kind === 'play' || (Boolean(m.shown?.battle) && (!after || Boolean(after.damageResolved)));
  const hold = beat.kind === 'settle' && lands;
  const next = { ...m, shown: beat.state, beat, queue, impact: hold };
  // Nothing to look at: do not hold the board for it
  return beat.kind === 'settle' && !hold ? stepForward(next) : next;
}

export function useBattleStage(live: GameState | null, speed: PlaySpeed, humanSeat: Seat): Stage {
  const direct: StageMemory = { live, shown: live, beat: null, impact: false, queue: [], held: [] };
  const [memory, setMemory] = useState<StageMemory>(direct);
  let m = memory;
  if (live !== m.live || (speed === 'instant' && m.beat)) {
    if (!live || !m.live || speed === 'instant' || isUnrelated(m.live, live)) m = direct;
    else {
      const plan = planBeats(m.live, live, m.held, humanSeat);
      // An impact that is only lingering gives way to whatever happens next
      const idle = !m.beat || (m.beat.kind === 'settle' && m.queue.length === 0);
      m = { ...m, live, held: plan.held, queue: [...m.queue, ...plan.beats] };
      if (idle) m = stepForward(m);
    }
    // Decided while rendering, so the finished board never flashes up before its own animation
    setMemory(m);
  }

  const beat = m.beat;
  const advance = useCallback(() => setMemory(cur => (cur.beat ? stepForward(cur) : cur)), []);
  const ms = beat && beat.kind !== 'play' ? beatMs(beat.kind, speed, m.impact) : null;
  useEffect(() => {
    if (!beat || ms === null) return;
    // Only this beat may be ended by its own clock
    const t = window.setTimeout(() => setMemory(cur => (cur.beat === beat ? stepForward(cur) : cur)), ms);
    return () => window.clearTimeout(t);
  }, [beat, ms]);

  return { shown: m.shown, beat, busy: beat !== null, behind: m.shown !== m.live, advance };
}
