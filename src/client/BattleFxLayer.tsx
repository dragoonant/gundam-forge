import { useCallback, useEffect, useRef, useState } from 'react';
import { CARDS } from '../data/cards.ts';
import { TOKENS } from '../data/tokens.ts';
import type { LogEvent, Seat } from '../engine/types.ts';
import { useCardZoom } from './CardZoom.tsx';
import { COLOR_PALETTE, ColorIcon } from './ColorIcon.tsx';
import { getCardArtUrl } from './artManifest.ts';

interface Point {
  x: number;
  y: number;
}

type AttackStyle = 'beam' | 'twin-beam' | 'melee';
type ExplosionVariant = 'supernova' | 'bisect' | 'chain' | 'emp';

interface SpotlightTarget {
  point: Point;
  label: string;
  cardId?: string;
}

interface SpotlightItem {
  id: number;
  cardId: string;
  actorLabel: string;
  actionKind: string;
  outcome: string;
  accent: string;
  targets: SpotlightTarget[];
  durationMs: number;
  remainingMs: number;
}

interface RecapPill {
  id: number;
  cardId?: string;
  kicker: string;
  text: string;
  accent: string;
  expiresAt: number;
}

type FxItem =
  | {
      id: number;
      kind: 'attack';
      style: AttackStyle;
      from: Point;
      to: Point;
      accent: string;
      label: string;
      expiresAt: number;
    }
  | {
      id: number;
      kind: 'explode';
      variant: ExplosionVariant;
      at: Point;
      accent: string;
      label: string;
      expiresAt: number;
    }
  | {
      id: number;
      kind: 'deploy';
      at: Point;
      accent: string;
      isLink?: boolean;
      label?: string;
      expiresAt: number;
    }
  | {
      id: number;
      kind: 'shield-shatter';
      at: Point;
      accent: string;
      expiresAt: number;
    }
  | {
      id: number;
      kind: 'blocker-wall';
      at: Point;
      accent: string;
      expiresAt: number;
    }
  | {
      id: number;
      kind: 'pop';
      at: Point;
      text: string;
      accent: string;
      variant?: 'damage' | 'heal' | 'buff' | 'debuff' | 'status' | 'destroy';
      delayMs?: number;
      durationMs: number;
      expiresAt: number;
    };

function cardName(id?: string): string {
  if (!id) return '';
  return CARDS[id]?.name ?? TOKENS[id]?.name ?? id;
}

/**
 * Reading-time scaled spotlight duration (Hearthstone / LoR / MTG Arena pacing):
 * Scales with rules + outcome word count so complex cards stay readable without rushing.
 */
function computeSpotlightMs(
  speed: 'full' | 'quick' | 'instant',
  cardId: string,
  outcome: string,
  isComplex: boolean
): number {
  if (speed === 'instant') return 0;
  const summary = CARDS[cardId]?.summary ?? '';
  const words = `${summary} ${outcome}`.trim().split(/\s+/).filter(Boolean).length;
  if (speed === 'quick') {
    return Math.min(3400, Math.max(2000, (isComplex ? 2200 : 1900) + words * 38));
  }
  return Math.min(7200, Math.max(4500, (isComplex ? 4800 : 4200) + words * 85));
}

function classifyAttackStyle(cardId?: string): AttackStyle {
  if (!cardId) return 'beam';
  const def = CARDS[cardId];
  const tok = TOKENS[cardId];
  const name = (def?.name ?? tok?.name ?? '').toLowerCase();
  if (
    /barbatos|gusion|exia|master gundam|shining|deathscythe|altron|shenlong|sword impulse|gouf|zaku|dom|graze|demi|mobile worker|cgs|mace|saber/.test(
      name
    )
  ) {
    return 'melee';
  }
  if (def && def.level >= 5) return 'twin-beam';
  return 'beam';
}

function getZoneCenter(
  seat: Seat,
  zone: 'unit' | 'base' | 'shield' | 'player' | undefined,
  slotIndex: number | undefined,
  humanSeat: Seat
): Point {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;

  if (typeof document !== 'undefined') {
    let selector = '';
    if (zone === 'unit' && slotIndex !== undefined) {
      selector = `[data-board-slot="s${seat}-${slotIndex}"]`;
    } else if (zone === 'base') {
      selector = `[data-board-zone="base-${seat}"]`;
    } else if (zone === 'shield' || zone === 'player') {
      selector = `[data-board-zone="shields-${seat}"]`;
    }
    if (selector) {
      const el = document.querySelector(selector);
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        }
      }
    }
  }

  const isBottom = seat === humanSeat;
  if (zone === 'base' || zone === 'shield' || zone === 'player') {
    return { x: vw * 0.1, y: isBottom ? vh * 0.68 : vh * 0.24 };
  }
  const col = slotIndex !== undefined ? (slotIndex + 0.5) / 6 : 0.5;
  return { x: vw * (0.16 + col * 0.68), y: isBottom ? vh * 0.64 : vh * 0.28 };
}

const EXPLOSION_VARIANTS: ExplosionVariant[] = ['supernova', 'bisect', 'chain', 'emp'];

export function BattleFxLayer({
  log,
  speed,
  humanSeat,
  hasHumanPending = false,
  aiPending = false,
  onBoardShake,
  onSpotlightBusyChange,
}: {
  log: LogEvent[];
  speed: 'full' | 'quick' | 'instant';
  humanSeat: Seat;
  hasHumanPending?: boolean;
  aiPending?: boolean;
  onBoardShake?: () => void;
  onSpotlightBusyChange?: (busy: boolean) => void;
}) {
  const { showZoom, clearZoom } = useCardZoom();
  const [items, setItems] = useState<FxItem[]>([]);
  const [spotlightQueue, setSpotlightQueue] = useState<SpotlightItem[]>([]);
  const [recapPills, setRecapPills] = useState<RecapPill[]>([]);
  const [hoverPaused, setHoverPaused] = useState(false);

  const lastSeqRef = useRef(0);
  const nextIdRef = useRef(1);
  const recentCmdRef = useRef<{ cardId: string; seat: Seat; at: number } | null>(null);
  const hoverPausedRef = useRef(false);

  const spotlight = spotlightQueue[0] ?? null;

  const advanceSpotlight = useCallback(() => {
    hoverPausedRef.current = false;
    setHoverPaused(false);
    setSpotlightQueue(prev => prev.slice(1));
  }, []);

  const dismissRecap = useCallback((id: number) => {
    setRecapPills(prev => prev.filter(p => p.id !== id));
  }, []);

  // Keep parent AI turn driver synced with whether any spotlight beat is currently active
  useEffect(() => {
    onSpotlightBusyChange?.(spotlightQueue.length > 0);
  }, [spotlightQueue.length, onSpotlightBusyChange]);

  useEffect(() => {
    return () => {
      onSpotlightBusyChange?.(false);
    };
  }, [onSpotlightBusyChange]);

  // Never cover an active human decision modal (Mulligan, Block Step, Target Picker)
  useEffect(() => {
    if (hasHumanPending) {
      hoverPausedRef.current = false;
      setHoverPaused(false);
      setSpotlightQueue([]);
    }
  }, [hasHumanPending]);

  // Keyboard skip (Space / Enter / Escape) advances current spotlight beat immediately
  useEffect(() => {
    if (!spotlight) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        advanceSpotlight();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [spotlight, advanceSpotlight]);

  // Deterministic 60ms sweeper for spatial FX, recap pills, and hover-pausable spotlight queue
  const hasAnything = items.length > 0 || spotlightQueue.length > 0 || recapPills.length > 0;
  useEffect(() => {
    if (!hasAnything) return;
    let lastTick = Date.now();
    const interval = window.setInterval(() => {
      const now = Date.now();
      const dt = Math.min(200, Math.max(0, now - lastTick));
      lastTick = now;

      setItems(prev => {
        if (prev.length === 0) return prev;
        const next = prev.filter(x => x.expiresAt > now);
        return next.length === prev.length ? prev : next;
      });

      setRecapPills(prev => {
        if (prev.length === 0) return prev;
        const next = prev.filter(x => x.expiresAt > now);
        return next.length === prev.length ? prev : next;
      });

      if (!hoverPausedRef.current) {
        setSpotlightQueue(prev => {
          if (prev.length === 0) return prev;
          const head = prev[0];
          const nextRem = head.remainingMs - dt;
          if (nextRem <= 0) {
            return prev.slice(1);
          }
          return [{ ...head, remainingMs: nextRem }, ...prev.slice(1)];
        });
      }
    }, 60);
    return () => window.clearInterval(interval);
  }, [hasAnything]);

  useEffect(() => {
    if (log.length === 0) {
      lastSeqRef.current = 0;
      setItems([]);
      setSpotlightQueue([]);
      setRecapPills([]);
      return;
    }
    const fresh = log.filter(ev => ev.seq > lastSeqRef.current);
    if (fresh.length === 0) return;
    lastSeqRef.current = fresh[fresh.length - 1].seq;
    if (speed === 'instant') {
      setSpotlightQueue([]);
      return;
    }

    const now = Date.now();
    const scale = speed === 'quick' ? 0.62 : 1.0;
    const popMs = speed === 'quick' ? 1350 : 2100;
    const recapMs = speed === 'quick' ? 3600 : 6000;

    const spawned: FxItem[] = [];
    const queuedSpots: SpotlightItem[] = [];
    const newRecaps: RecapPill[] = [];
    let shouldShake = false;

    // Smart per-slot vertical staggering so simultaneous floating texts (e.g. -1 and +3 AP) stack cleanly
    const slotPopCount = new Map<string, number>();
    const pushFloatingPop = (
      seat: Seat,
      zone: 'unit' | 'base' | 'shield' | 'player' | undefined,
      slotIndex: number | undefined,
      text: string,
      accent: string,
      variant: 'damage' | 'heal' | 'buff' | 'debuff' | 'status' | 'destroy'
    ) => {
      const basePt = getZoneCenter(seat, zone, slotIndex, humanSeat);
      const key = `${seat}-${zone ?? 'unit'}-${slotIndex ?? 'x'}`;
      const stackIdx = slotPopCount.get(key) ?? 0;
      slotPopCount.set(key, stackIdx + 1);
      const delayMs = stackIdx * 130;
      spawned.push({
        id: nextIdRef.current++,
        kind: 'pop',
        at: { x: basePt.x, y: basePt.y - 14 - stackIdx * 32 },
        text,
        accent,
        variant,
        delayMs,
        durationMs: popMs,
        expiresAt: now + popMs + delayMs,
      });
    };

    const pushSpotlight = (spec: Omit<SpotlightItem, 'id' | 'durationMs' | 'remainingMs'>, isComplex: boolean) => {
      const dur = computeSpotlightMs(speed, spec.cardId, spec.outcome, isComplex);
      if (dur <= 0) return;
      queuedSpots.push({
        ...spec,
        id: nextIdRef.current++,
        durationMs: dur,
        remainingMs: dur,
      });
    };

    const pushRecap = (kicker: string, text: string, accent: string, cardId?: string) => {
      newRecaps.push({
        id: nextIdRef.current++,
        cardId,
        kicker,
        text,
        accent,
        expiresAt: now + recapMs,
      });
    };

    // Collect all targeted effect resolutions in this batch keyed by their source cardId
    const isEffectDamageEvent = (e: LogEvent): boolean =>
      (e.type === 'DAMAGE_UNIT' && (e.amount ?? 0) > 0 && !(e.detail ?? '').includes('battle')) ||
      (e.type === 'SHIELD_BREAK' && Boolean(e.via && CARDS[e.via]));

    const resBySource = new Map<string, LogEvent[]>();
    for (const ev of fresh) {
      const src = ev.sourceCardId ?? (ev.via && CARDS[ev.via] ? ev.via : undefined);
      if (
        src &&
        CARDS[src] &&
        (ev.type === 'BUFF_STAT' ||
          ev.type === 'DAMAGE_UNIT' ||
          ev.type === 'REST_UNIT' ||
          ev.type === 'UNIT_BOUNCE' ||
          ev.type === 'UNIT_DESTROY' ||
          ev.type === 'UNIT_RECOVER' ||
          ev.type === 'SHIELD_BREAK')
      ) {
        const list = resBySource.get(src) ?? [];
        list.push(ev);
        resBySource.set(src, list);
      }
    }

    const buildTargetsFromEvents = (evs: LogEvent[]): SpotlightTarget[] => {
      const targets: SpotlightTarget[] = [];
      const seenKeys = new Set<string>();
      for (const e of evs) {
        const tSeat: Seat = e.targetSeat ?? e.seat;
        const zone = e.targetZone ?? 'unit';
        const slot = e.targetSlotIndex ?? e.slotIndex;
        const key = `${tSeat}-${zone}-${slot ?? 'x'}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        targets.push({
          point: getZoneCenter(tSeat, zone, slot, humanSeat),
          label: cardName(e.targetCardId ?? e.cardId) || (zone === 'base' ? 'Base' : 'Shields'),
          cardId: e.targetCardId ?? e.cardId,
        });
      }
      return targets;
    };

    const handledSourceIds = new Set<string>();

    for (const ev of fresh.slice(-12)) {
      const actorLabel = ev.seat === humanSeat ? 'YOUR PLAY' : 'ENEMY PLAY';
      const isEnemyActor = ev.seat !== humanSeat;

      if (ev.type === 'UNIT_DEPLOY' || ev.type === 'TOKEN_DEPLOY') {
        const at = getZoneCenter(ev.seat, 'unit', ev.slotIndex, humanSeat);
        spawned.push({
          id: nextIdRef.current++,
          kind: 'deploy',
          at,
          accent: ev.seat === humanSeat ? '#38bdf8' : '#fb7185',
          label: 'DEPLOY',
          expiresAt: now + Math.round(920 * scale),
        });
        // Only show a center spotlight for ENEMY deploys; your own deploy already animates right where you dropped it
        // (if it immediately deals effect damage in the same batch, merge those targets onto the spotlight!)
        if (isEnemyActor && !hasHumanPending && !aiPending && ev.cardId) {
          const dmgEvs = (resBySource.get(ev.cardId) ?? []).filter(isEffectDamageEvent);
          const slotLabel = `E${(ev.slotIndex ?? 0) + 1}`;
          if (dmgEvs.length > 0) {
            handledSourceIds.add(ev.cardId);
            const outcome = dmgEvs.map(r => r.detail ?? r.message).join(' • ');
            pushSpotlight(
              {
                cardId: ev.cardId,
                actorLabel,
                actionKind: 'DEPLOY & DAMAGE EFFECT',
                outcome,
                accent: '#fb7185',
                targets: buildTargetsFromEvents(dmgEvs),
              },
              true
            );
            pushRecap('DAMAGE EFFECT', `${cardName(ev.cardId)} → ${outcome}`, '#fb7185', ev.cardId);
          } else {
            pushSpotlight(
              {
                cardId: ev.cardId,
                actorLabel,
                actionKind: 'UNIT DEPLOYED',
                outcome: ev.message,
                accent: '#fb7185',
                targets: [{ point: at, label: `Slot ${slotLabel}`, cardId: ev.cardId }],
              },
              Boolean(CARDS[ev.cardId]?.summary)
            );
          }
        }
      } else if (ev.type === 'BASE_DEPLOY') {
        const at = getZoneCenter(ev.seat, 'base', undefined, humanSeat);
        spawned.push({
          id: nextIdRef.current++,
          kind: 'deploy',
          at,
          accent: '#38bdf8',
          label: 'BASE ONLINE',
          expiresAt: now + Math.round(960 * scale),
        });
        if (isEnemyActor && !hasHumanPending && !aiPending && ev.cardId) {
          pushSpotlight(
            {
              cardId: ev.cardId,
              actorLabel,
              actionKind: 'BASE DEPLOYED',
              outcome: ev.message,
              accent: '#38bdf8',
              targets: [{ point: at, label: 'Enemy Base', cardId: ev.cardId }],
            },
            true
          );
          pushRecap('BASE DEPLOYED', `${cardName(ev.cardId)} deployed`, '#38bdf8', ev.cardId);
        }
      } else if (ev.type === 'PILOT_PAIR' || ev.type === 'LINK_ACTIVATE') {
        const at = getZoneCenter(ev.seat, 'unit', ev.slotIndex ?? ev.targetSlotIndex, humanSeat);
        const isLink = ev.type === 'LINK_ACTIVATE';
        spawned.push({
          id: nextIdRef.current++,
          kind: 'deploy',
          at,
          accent: '#facc15',
          isLink,
          label: isLink ? 'LINK SYNC!' : 'PILOT PAIRED',
          expiresAt: now + Math.round(1100 * scale),
        });
        if (isEnemyActor && !hasHumanPending && !aiPending && ev.cardId) {
          pushSpotlight(
            {
              cardId: ev.cardId,
              actorLabel,
              actionKind: isLink ? 'LINK UNIT ACTIVATED!' : 'PILOT PAIRED',
              outcome: ev.detail ?? ev.message,
              accent: '#facc15',
              targets: [{ point: at, label: cardName(ev.targetCardId) || 'Unit', cardId: ev.targetCardId }],
            },
            true
          );
          pushRecap(
            isLink ? 'LINK ACTIVATED' : 'PILOT PAIRED',
            `${cardName(ev.cardId)} → ${cardName(ev.targetCardId)}`,
            '#facc15',
            ev.cardId
          );
        }
      } else if (ev.type === 'COMMAND_PLAY') {
        if (ev.cardId) {
          recentCmdRef.current = { cardId: ev.cardId, seat: ev.seat, at: now };
        }
        if (!hasHumanPending && !aiPending && ev.cardId) {
          const resolved = resBySource.get(ev.cardId) ?? [];
          handledSourceIds.add(ev.cardId);
          const targets = buildTargetsFromEvents(resolved);
          const outcome =
            resolved.length > 0
              ? resolved.map(r => r.detail ?? r.message).join(' • ')
              : ev.detail ?? CARDS[ev.cardId]?.summary ?? 'Command resolved.';
          pushSpotlight(
            {
              cardId: ev.cardId,
              actorLabel,
              actionKind: 'COMMAND ACTIVATED',
              outcome,
              accent: '#c084fc',
              targets,
            },
            true
          );
          pushRecap('COMMAND', `${cardName(ev.cardId)}: ${outcome}`, '#c084fc', ev.cardId);
        }
      } else if (ev.type === 'BURST_TRIGGER') {
        if (!hasHumanPending && !aiPending && ev.cardId) {
          const resolved = resBySource.get(ev.cardId) ?? [];
          handledSourceIds.add(ev.cardId);
          const outcome =
            resolved.length > 0
              ? resolved.map(r => r.detail ?? r.message).join(' • ')
              : CARDS[ev.cardId]?.summary ?? ev.message;
          pushSpotlight(
            {
              cardId: ev.cardId,
              actorLabel: ev.seat === humanSeat ? 'YOUR SHIELD BURST' : 'ENEMY SHIELD BURST',
              actionKind: 'SHIELD BURST!',
              outcome,
              accent: '#38bdf8',
              targets: buildTargetsFromEvents(resolved),
            },
            true
          );
          pushRecap('SHIELD BURST', `${cardName(ev.cardId)} activated!`, '#38bdf8', ev.cardId);
        }
      } else if (ev.type === 'ATTACK_DECLARE') {
        const from = getZoneCenter(ev.seat, 'unit', ev.slotIndex, humanSeat);
        const defSeat: Seat = ev.targetSeat ?? (ev.seat === 0 ? 1 : 0);
        const to = getZoneCenter(defSeat, ev.targetZone ?? 'shield', ev.targetSlotIndex, humanSeat);
        const style = classifyAttackStyle(ev.cardId);
        spawned.push({
          id: nextIdRef.current++,
          kind: 'attack',
          style,
          from,
          to,
          accent: ev.seat === humanSeat ? '#38bdf8' : '#fb7185',
          label: `${cardName(ev.cardId)} → ${ev.targetCardId ? cardName(ev.targetCardId) : 'SHIELDS'}`,
          expiresAt: now + Math.round(1050 * scale),
        });
      } else if (ev.type === 'BLOCK_DECLARE') {
        const at = getZoneCenter(ev.seat, 'unit', ev.slotIndex, humanSeat);
        spawned.push({
          id: nextIdRef.current++,
          kind: 'blocker-wall',
          at,
          accent: '#38bdf8',
          expiresAt: now + Math.round(1050 * scale),
        });
        pushFloatingPop(ev.seat, 'unit', ev.slotIndex, 'BLOCKED!', '#38bdf8', 'status');
      } else if (ev.type === 'BUFF_STAT' || ev.type === 'REST_UNIT' || ev.type === 'UNIT_BOUNCE') {
        const targetSeat: Seat = ev.targetSeat ?? ev.seat;
        const popText =
          ev.type === 'REST_UNIT'
            ? 'RESTED'
            : ev.type === 'UNIT_BOUNCE'
              ? 'RETURNED'
              : ev.amount !== undefined && ev.amount !== 0
                ? `${ev.amount > 0 ? `+${ev.amount}` : ev.amount} AP`
                : ev.detail ?? 'BUFFED';
        const popAccent =
          ev.type === 'REST_UNIT'
            ? '#f59e0b'
            : ev.type === 'UNIT_BOUNCE'
              ? '#38bdf8'
              : (ev.amount ?? 1) < 0
                ? '#fb7185'
                : '#4ade80';
        const variant =
          ev.type === 'REST_UNIT' || ev.type === 'UNIT_BOUNCE'
            ? 'status'
            : (ev.amount ?? 1) < 0
              ? 'debuff'
              : 'buff';

        pushFloatingPop(targetSeat, ev.targetZone ?? 'unit', ev.targetSlotIndex ?? ev.slotIndex, popText, popAccent, variant);
      } else if (ev.type === 'DAMAGE_UNIT') {
        const targetSeat: Seat = ev.targetSeat ?? ev.seat;
        if ((ev.amount ?? 0) > 0) {
          pushFloatingPop(
            targetSeat,
            ev.targetZone ?? 'unit',
            ev.targetSlotIndex ?? ev.slotIndex,
            `-${ev.amount}`,
            '#ff4d6d',
            'damage'
          );
        } else {
          pushFloatingPop(
            targetSeat,
            ev.targetZone ?? 'unit',
            ev.targetSlotIndex ?? ev.slotIndex,
            '0 DMG',
            '#38bdf8',
            'status'
          );
        }
      } else if (ev.type === 'UNIT_RECOVER' && (ev.amount ?? 0) > 0) {
        pushFloatingPop(ev.seat, 'unit', ev.slotIndex, `+${ev.amount} HP`, '#4ade80', 'heal');
      } else if (ev.type === 'SHIELD_BREAK') {
        const targetSeat = ev.targetSeat ?? ev.seat;
        const at = getZoneCenter(targetSeat, 'shield', undefined, humanSeat);
        shouldShake = true;
        spawned.push({
          id: nextIdRef.current++,
          kind: 'shield-shatter',
          at,
          accent: '#38bdf8',
          expiresAt: now + Math.round(1100 * scale),
        });
        // Non-blocking floating shield loss text + compact recap (Burst triggers still show a spotlight)
        pushFloatingPop(targetSeat, 'shield', undefined, '-1 SHIELD', '#f97316', 'damage');
        pushRecap(
          'SHIELD SHATTERED',
          `${ev.seat === humanSeat ? 'Your' : 'Enemy'} Shield broke — ${cardName(ev.cardId)}`,
          '#f97316',
          ev.cardId
        );
      } else if (ev.type === 'UNIT_DESTROY' || ev.type === 'BASE_DESTROY') {
        const isBase = ev.type === 'BASE_DESTROY';
        const at = getZoneCenter(ev.seat, isBase ? 'base' : 'unit', ev.slotIndex, humanSeat);
        const variant = EXPLOSION_VARIANTS[ev.seq % EXPLOSION_VARIANTS.length];
        shouldShake = true;
        spawned.push({
          id: nextIdRef.current++,
          kind: 'explode',
          variant,
          at,
          accent: variant === 'emp' ? '#38bdf8' : variant === 'bisect' ? '#facc15' : '#ef4444',
          label: `${cardName(ev.cardId)} DESTROYED`,
          expiresAt: now + Math.round(1250 * scale),
        });
        if (ev.detail !== 'Scrapped') {
          // Explosion + bold floating DESTROYED! right on the slot + non-blocking recap (no blocking center popup)
          pushFloatingPop(ev.seat, isBase ? 'base' : 'unit', ev.slotIndex, isBase ? 'BASE DESTROYED!' : 'DESTROYED!', '#ef4444', 'destroy');
          pushRecap(isBase ? 'BASE DESTROYED' : 'UNIT DESTROYED', ev.message, '#ef4444', ev.cardId);
        }
      }
    }

    // Promote COMMAND card resolutions AND any card effect that deals damage (Unit/Pilot/Base/Command pings & wipes);
    // Non-damage Unit/Pilot/Base heals, buffs, and rests stay cleanly as floating on-card text!
    if (!hasHumanPending && !aiPending && resBySource.size > 0) {
      for (const [srcId, evs] of resBySource.entries()) {
        if (handledSourceIds.has(srcId)) continue;
        const srcDef = CARDS[srcId];
        if (!srcDef) continue;
        const isCmd = srcDef.type === 'COMMAND';
        const dmgEvs = evs.filter(isEffectDamageEvent);
        if (!isCmd && dmgEvs.length === 0) continue;

        const relevantEvs = isCmd ? evs : dmgEvs;
        const srcSeat: Seat =
          recentCmdRef.current?.cardId === srcId
            ? recentCmdRef.current.seat
            : relevantEvs[0].type === 'BUFF_STAT' && (relevantEvs[0].amount ?? 1) > 0
              ? relevantEvs[0].seat
              : relevantEvs[0].seat === 0
                ? 1
                : 0;
        const targets = buildTargetsFromEvents(relevantEvs);
        const outcome = relevantEvs.map(e => e.detail ?? e.message).join(' • ');
        const accent = isCmd ? '#c084fc' : '#f97316';
        const kindLabel = isCmd ? 'COMMAND RESOLVED' : 'DAMAGE EFFECT';
        pushSpotlight(
          {
            cardId: srcId,
            actorLabel: srcSeat === humanSeat ? 'YOUR PLAY' : 'ENEMY PLAY',
            actionKind: kindLabel,
            outcome,
            accent,
            targets,
          },
          true
        );
        pushRecap(kindLabel, `${srcDef.name} → ${outcome}`, accent, srcId);
      }
    }

    if (shouldShake) onBoardShake?.();
    if (spawned.length > 0) {
      setItems(prev => [...prev.slice(-14), ...spawned]);
    }
    if (newRecaps.length > 0) {
      setRecapPills(prev => [...prev.slice(-1), ...newRecaps].slice(-2));
    }
    if (queuedSpots.length > 0) {
      setSpotlightQueue(prev => [...prev.slice(-3), ...queuedSpots].slice(-4));
    }
  }, [log, speed, humanSeat, hasHumanPending, aiPending, onBoardShake]);

  if (items.length === 0 && !spotlight && recapPills.length === 0) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  const centerX = vw * 0.5;
  const centerY = vh * 0.46;

  const spotCard = spotlight ? CARDS[spotlight.cardId] : null;
  const spotToken = spotlight && !spotCard ? TOKENS[spotlight.cardId] : null;
  const spotArt = spotlight ? getCardArtUrl(spotlight.cardId) : null;
  const spotPal = COLOR_PALETTE[spotCard?.color ?? 'White'];
  const progressRatio = spotlight ? Math.max(0, Math.min(1, spotlight.remainingMs / Math.max(1, spotlight.durationMs))) : 0;

  return (
    <>
      {/* Non-blocking Spatial Combat / Deploy / Explosion FX Layer */}
      {items.length > 0 && (
        <div className="gf-fx-layer" aria-hidden="true">
          <svg className="gf-fx-svg" width="100%" height="100%">
            {items.map(fx => {
              if (fx.kind === 'attack' && (fx.style === 'beam' || fx.style === 'twin-beam')) {
                const dx = fx.to.x - fx.from.x;
                const dy = fx.to.y - fx.from.y;
                const len = Math.max(1, Math.hypot(dx, dy));
                const nx = (-dy / len) * 9;
                const ny = (dx / len) * 9;
                return (
                  <g key={fx.id} className="gf-fx-beam-group">
                    {fx.style === 'twin-beam' ? (
                      <>
                        <line
                          x1={fx.from.x + nx}
                          y1={fx.from.y + ny}
                          x2={fx.to.x + nx * 0.4}
                          y2={fx.to.y + ny * 0.4}
                          stroke={fx.accent}
                          strokeWidth="12"
                          strokeLinecap="round"
                          className="gf-fx-beam-outer"
                        />
                        <line
                          x1={fx.from.x + nx}
                          y1={fx.from.y + ny}
                          x2={fx.to.x + nx * 0.4}
                          y2={fx.to.y + ny * 0.4}
                          stroke="#ffffff"
                          strokeWidth="4"
                          strokeLinecap="round"
                          className="gf-fx-beam-core"
                        />
                        <line
                          x1={fx.from.x - nx}
                          y1={fx.from.y - ny}
                          x2={fx.to.x - nx * 0.4}
                          y2={fx.to.y - ny * 0.4}
                          stroke={fx.accent}
                          strokeWidth="12"
                          strokeLinecap="round"
                          className="gf-fx-beam-outer"
                        />
                        <line
                          x1={fx.from.x - nx}
                          y1={fx.from.y - ny}
                          x2={fx.to.x - nx * 0.4}
                          y2={fx.to.y - ny * 0.4}
                          stroke="#ffffff"
                          strokeWidth="4"
                          strokeLinecap="round"
                          className="gf-fx-beam-core"
                        />
                      </>
                    ) : (
                      <>
                        <line
                          x1={fx.from.x}
                          y1={fx.from.y}
                          x2={fx.to.x}
                          y2={fx.to.y}
                          stroke={fx.accent}
                          strokeWidth="14"
                          strokeLinecap="round"
                          className="gf-fx-beam-outer"
                        />
                        <line
                          x1={fx.from.x}
                          y1={fx.from.y}
                          x2={fx.to.x}
                          y2={fx.to.y}
                          stroke="#ffffff"
                          strokeWidth="5"
                          strokeLinecap="round"
                          className="gf-fx-beam-core"
                        />
                      </>
                    )}
                    <circle cx={fx.from.x} cy={fx.from.y} r="16" fill="#ffffff" stroke={fx.accent} strokeWidth="5" className="gf-fx-muzzle" />
                    <circle cx={fx.to.x} cy={fx.to.y} r="28" fill="none" stroke={fx.accent} strokeWidth="6" className="gf-fx-impact-ring" />
                  </g>
                );
              }
              if (fx.kind === 'attack' && fx.style === 'melee') {
                return (
                  <g key={fx.id} className="gf-fx-melee-group">
                    <line
                      x1={fx.from.x}
                      y1={fx.from.y}
                      x2={fx.to.x}
                      y2={fx.to.y}
                      stroke={fx.accent}
                      strokeWidth="3"
                      strokeDasharray="12 8"
                      opacity="0.65"
                    />
                    <path
                      d={`M ${fx.to.x - 56} ${fx.to.y - 48} Q ${fx.to.x + 6} ${fx.to.y - 8} ${fx.to.x + 58} ${fx.to.y + 46}`}
                      fill="none"
                      stroke={fx.accent}
                      strokeWidth="14"
                      strokeLinecap="round"
                      className="gf-fx-slash-arc"
                    />
                    <path
                      d={`M ${fx.to.x - 56} ${fx.to.y - 48} Q ${fx.to.x + 6} ${fx.to.y - 8} ${fx.to.x + 58} ${fx.to.y + 46}`}
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth="5"
                      strokeLinecap="round"
                      className="gf-fx-slash-arc"
                    />
                    <path
                      d={`M ${fx.to.x + 52} ${fx.to.y - 42} Q ${fx.to.x - 4} ${fx.to.y + 4} ${fx.to.x - 50} ${fx.to.y + 48}`}
                      fill="none"
                      stroke="#facc15"
                      strokeWidth="8"
                      strokeLinecap="round"
                      className="gf-fx-slash-arc-2"
                    />
                  </g>
                );
              }
              return null;
            })}
          </svg>

          {items.map(fx => {
            if (fx.kind === 'deploy') {
              return (
                <div
                  key={fx.id}
                  className={`gf-fx-deploy ${fx.isLink ? 'is-link-deploy' : ''}`}
                  style={{ left: fx.at.x, top: fx.at.y, ['--fx-accent' as string]: fx.accent }}
                >
                  <div className="gf-fx-deploy-ring" />
                  <div className="gf-fx-deploy-ring gf-fx-deploy-ring-2" />
                  {fx.label && <div className="gf-fx-deploy-tag">{fx.label}</div>}
                </div>
              );
            }
            if (fx.kind === 'blocker-wall') {
              return (
                <div
                  key={fx.id}
                  className="gf-fx-blocker-wall"
                  style={{ left: fx.at.x, top: fx.at.y, ['--fx-accent' as string]: fx.accent }}
                />
              );
            }
            if (fx.kind === 'shield-shatter') {
              return (
                <div
                  key={fx.id}
                  className="gf-fx-shield-shatter"
                  style={{ left: fx.at.x, top: fx.at.y, ['--fx-accent' as string]: fx.accent }}
                >
                  <span className="gf-shard s1" />
                  <span className="gf-shard s2" />
                  <span className="gf-shard s3" />
                  <span className="gf-shard s4" />
                  <span className="gf-shard s5" />
                  <span className="gf-shard s6" />
                </div>
              );
            }
            if (fx.kind === 'explode') {
              return (
                <div
                  key={fx.id}
                  className={`gf-fx-explode gf-explode-${fx.variant}`}
                  style={{ left: fx.at.x, top: fx.at.y, ['--fx-accent' as string]: fx.accent }}
                >
                  <div className="gf-exp-core" />
                  <div className="gf-exp-ring" />
                  <div className="gf-exp-ring-2" />
                  <div className="gf-exp-slash" />
                  <span className="gf-exp-spark p1" />
                  <span className="gf-exp-spark p2" />
                  <span className="gf-exp-spark p3" />
                  <span className="gf-exp-spark p4" />
                  <span className="gf-exp-spark p5" />
                  <span className="gf-exp-spark p6" />
                  <span className="gf-exp-spark p7" />
                  <span className="gf-exp-spark p8" />
                </div>
              );
            }
            if (fx.kind === 'pop') {
              return (
                <div
                  key={fx.id}
                  className={`gf-fx-pop-at ${fx.variant ? `is-${fx.variant}` : ''}`}
                  data-testid="floating-card-pop"
                  style={{
                    left: fx.at.x,
                    top: fx.at.y,
                    color: fx.accent,
                    animationDuration: `${fx.durationMs}ms`,
                    animationDelay: `${fx.delayMs ?? 0}ms`,
                  }}
                >
                  {fx.text}
                </div>
              );
            }
            return null;
          })}
        </div>
      )}

      {/* NON-BLOCKING RECENT EVENT RECAP PILLS (6.8s lingering memory rail — MTG Arena / Hearthstone pattern!) */}
      {recapPills.length > 0 && !spotlight && (
        <div className="gf-recap-tray" data-testid="event-recap-tray">
          {recapPills.map(p => {
            const art = p.cardId ? getCardArtUrl(p.cardId) : null;
            return (
              <div
                key={p.id}
                className="gf-recap-pill"
                style={{ ['--recap-accent' as string]: p.accent }}
                onClick={() => dismissRecap(p.id)}
                onPointerEnter={e => {
                  if (e.pointerType !== 'mouse' || !p.cardId) return;
                  const r = e.currentTarget.getBoundingClientRect();
                  showZoom({
                    cardId: p.cardId,
                    rect: { left: r.left, top: r.top, width: r.width, height: r.height },
                    pointerType: 'mouse',
                  });
                }}
                onPointerLeave={e => {
                  if (e.pointerType === 'mouse') clearZoom({ keepPinned: true });
                }}
              >
                {art && <img className="gf-recap-art" src={art} alt="" draggable={false} />}
                <div className="gf-recap-body">
                  <span className="gf-recap-kicker">{p.kicker}</span>
                  <span className="gf-recap-text">{p.text}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* READING-TIME SCALED PULSATING CENTER-SCREEN SPOTLIGHT + TARGETING ARROWS (HOVER PAUSES, CLICK ANYWHERE SKIPS!) */}
      {spotlight && (
        <div
          key={spotlight.id}
          className="gf-spotlight-backdrop"
          data-testid="card-play-spotlight"
          onPointerDown={e => {
            e.preventDefault();
            e.stopPropagation();
            advanceSpotlight();
          }}
        >
          {/* Glowing Animated SVG Targeting Arrows from Center Card -> Target Slot(s) */}
          {spotlight.targets.length > 0 && (
            <svg className="gf-spotlight-arrows" width="100%" height="100%" aria-hidden="true">
              <defs>
                <marker
                  id={`gf-arrow-head-${spotlight.id}`}
                  viewBox="0 0 14 14"
                  refX="10"
                  refY="7"
                  markerWidth="10"
                  markerHeight="10"
                  orient="auto-start-reverse"
                >
                  <path d="M 1 1 L 13 7 L 1 13 L 4 7 Z" fill={spotlight.accent} stroke="#050811" strokeWidth="1" />
                </marker>
              </defs>
              {spotlight.targets.map((t, idx) => {
                const dx = t.point.x - centerX;
                const dy = t.point.y - centerY;
                const dist = Math.max(1, Math.hypot(dx, dy));
                const ux = dx / dist;
                const uy = dy / dist;
                const startOffset = Math.min(82, dist * 0.28);
                const endOffset = Math.min(28, dist * 0.18);
                const sx = centerX + ux * startOffset;
                const sy = centerY + uy * startOffset;
                const ex = t.point.x - ux * endOffset;
                const ey = t.point.y - uy * endOffset;
                const curve = Math.min(48, dist * 0.16) * (idx % 2 === 0 ? -1 : 1);
                const mx = (sx + ex) / 2 - uy * curve;
                const my = (sy + ey) / 2 + ux * curve;
                const pathD = `M ${sx} ${sy} Q ${mx} ${my} ${ex} ${ey}`;
                return (
                  <g key={idx} className="gf-spotlight-arrow-group">
                    <path
                      d={pathD}
                      fill="none"
                      stroke={spotlight.accent}
                      strokeWidth="10"
                      strokeLinecap="round"
                      opacity="0.35"
                    />
                    <path
                      d={pathD}
                      fill="none"
                      stroke={spotlight.accent}
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      strokeDasharray="16 10"
                      markerEnd={`url(#gf-arrow-head-${spotlight.id})`}
                      className="gf-spotlight-arrow-flow"
                    />
                    <circle
                      cx={t.point.x}
                      cy={t.point.y}
                      r="34"
                      fill="rgba(250, 204, 21, 0.12)"
                      stroke={spotlight.accent}
                      strokeWidth="3.5"
                      className="gf-spotlight-reticle"
                    />
                    <circle
                      cx={t.point.x}
                      cy={t.point.y}
                      r="46"
                      fill="none"
                      stroke="#facc15"
                      strokeWidth="2"
                      strokeDasharray="8 6"
                      className="gf-spotlight-reticle-outer"
                    />
                  </g>
                );
              })}
            </svg>
          )}

          {/* Target Callout Badges Directly Over Each Targeted Slot */}
          {spotlight.targets.map((t, idx) => (
            <div
              key={idx}
              className="gf-spotlight-target-pill"
              style={{
                left: t.point.x,
                top: Math.max(58, t.point.y - 54),
                ['--spot-accent' as string]: spotlight.accent,
              }}
            >
              TARGET: {t.label}
            </div>
          ))}

          {/* Pulsating Center-Screen Card (Hovering pauses countdown cleanly!) */}
          <div
            className={`gf-spotlight-card ${hoverPaused ? 'is-paused' : ''}`}
            style={{
              ['--spot-accent' as string]: spotlight.accent,
              ['--card-accent' as string]: spotPal.main,
            }}
            onPointerEnter={e => {
              if (e.pointerType === 'mouse') {
                hoverPausedRef.current = true;
                setHoverPaused(true);
              }
            }}
            onPointerLeave={e => {
              if (e.pointerType === 'mouse') {
                hoverPausedRef.current = false;
                setHoverPaused(false);
              }
            }}
          >
            <div className="gf-spotlight-banner">
              <span className="gf-spotlight-actor">{spotlight.actorLabel}</span>
              <span className="gf-spotlight-kind">
                {spotlight.actionKind}
                {spotlightQueue.length > 1 ? ` (1/${spotlightQueue.length})` : ''}
              </span>
            </div>

            <div className="gf-spotlight-card-head">
              <div className="gf-zoom-badges">
                {spotCard && (
                  <>
                    <span className="gf-hex-badge gf-lv">LV {spotCard.level}</span>
                    <span className="gf-hex-badge gf-cost">C {spotCard.cost}</span>
                    <ColorIcon color={spotCard.color} size={18} />
                  </>
                )}
              </div>
              <span className="gf-zoom-type">{spotCard ? `${spotCard.type} • ${spotCard.id}` : 'TOKEN'}</span>
            </div>

            <div className="gf-spotlight-art">
              {spotArt ? (
                <img src={spotArt} alt={spotCard?.name ?? spotToken?.name ?? ''} draggable={false} />
              ) : (
                <div className="gf-art-fallback" style={{ background: `linear-gradient(135deg, ${spotPal.dark}, ${spotPal.main})` }}>
                  <span className="gf-art-fallback-name">{spotCard?.name ?? spotToken?.name}</span>
                </div>
              )}
            </div>

            <div className="gf-spotlight-title">{spotCard?.name ?? spotToken?.name ?? spotlight.cardId}</div>

            {spotCard?.summary && <div className="gf-spotlight-rules">{spotCard.summary}</div>}

            <div className="gf-spotlight-outcome">
              <strong>RESULT:</strong> {spotlight.outcome}
            </div>

            <div className={`gf-spotlight-skip-bar ${hoverPaused ? 'is-paused' : ''}`}>
              <div
                className="gf-spotlight-progress-bar"
                style={{ transform: `scaleX(${progressRatio})` }}
              />
              <span>
                {hoverPaused
                  ? 'PAUSED WHILE READING — Click anywhere to continue'
                  : `Hover card to pause • Click anywhere to continue (${(spotlight.remainingMs / 1000).toFixed(1)}s)`}
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
