import { useLayoutEffect, useState } from 'react';
import type { GameState, LogEvent, Seat } from '../engine/types.ts';
import { cardName } from './battleBeats.ts';

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Lanes {
  attacker: Box;
  target: Box;
  /** Where the attack was headed before a Blocker stepped in. */
  original: Box | null;
}

function boxOf(selector: string): Box | null {
  // The card itself when there is one: slots are wider than the card they hold
  const el = document.querySelector(`${selector} .gf-card`) ?? document.querySelector(selector);
  const r = el?.getBoundingClientRect();
  return r && r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height } : null;
}

/** The point where a line from the middle of a card toward (tx, ty) leaves that card. */
function edge(b: Box, tx: number, ty: number, gap: number) {
  const dx = tx - b.x;
  const dy = ty - b.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const reach = Math.min(b.w / 2 / Math.max(0.001, Math.abs(dx / len)), b.h / 2 / Math.max(0.001, Math.abs(dy / len)), len * 0.42) + gap;
  return { x: b.x + (dx / len) * reach, y: b.y + (dy / len) * reach };
}

function arrowPath(from: Box, to: Box, scale: number) {
  const a = edge(from, to.x, to.y, -16 * scale);
  const b = edge(to, from.x, from.y, -26 * scale);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const bow = Math.min(60, len * 0.12);
  const c = { x: (a.x + b.x) / 2 - (dy / len) * bow, y: (a.y + b.y) / 2 + (dx / len) * bow };
  // The shaft stops inside the head, so its blunt end never pokes out past the tip
  const back = Math.max(1, Math.hypot(b.x - c.x, b.y - c.y));
  const ux = (b.x - c.x) / back;
  const uy = (b.y - c.y) / back;
  const head = Math.min(34 * scale, len * 0.45);
  const neck = { x: b.x - ux * head * 0.7, y: b.y - uy * head * 0.7 };
  const wing = head * 0.62;
  const base = { x: b.x - ux * head, y: b.y - uy * head };
  return {
    shaft: `M ${a.x} ${a.y} Q ${c.x} ${c.y} ${neck.x} ${neck.y}`,
    head: `M ${b.x} ${b.y} L ${base.x - uy * wing} ${base.y + ux * wing} L ${neck.x} ${neck.y} L ${base.x + uy * wing} ${base.y - ux * wing} Z`,
  };
}

/** The attack that started the battle on screen; a Blocker replaces the target in the state, but not in the log. */
function declaredAttack(s: GameState): LogEvent | undefined {
  for (let i = s.log.length - 1; i >= 0; i--) {
    const e = s.log[i];
    if (e.type === 'ATTACK_DECLARE') return e.unitUid === s.battle?.attackerUid ? e : undefined;
  }
  return undefined;
}

/**
 * Arrow from the attacker to what it is attacking, up for as long as the battle lasts. When a Blocker steps in the
 * arrow bends to it, and a broken line keeps showing where the attack was going.
 */
export function CombatArrows({ state, humanSeat }: { state: GameState; humanSeat: Seat }) {
  const battle = state.battle;
  const [lanes, setLanes] = useState<Lanes | null>(null);
  const [view, setView] = useState(0);

  const units = battle ? state.players[battle.defenderSeat].units : [];
  const attacker = battle ? state.players[battle.attackerSeat].units.find(u => u.uid === battle.attackerUid) : undefined;
  const targetUid = battle?.target.kind === 'unit' ? battle.target.unitUid : null;
  const targetUnit = targetUid ? units.find(u => u.uid === targetUid) : undefined;
  const declared = battle ? declaredAttack(state) : undefined;
  const live = Boolean(battle && !battle.damageResolved && attacker && (battle.target.kind === 'player' || targetUnit));

  const seat = battle?.defenderSeat ?? 0;
  const wall = state.players[seat].base ? `[data-board-zone="base-${seat}"]` : `[data-board-zone="shields-${seat}"]`;
  const slot = (s: Seat, i: number) => `[data-board-slot="s${s}-${i}"]`;
  const fromSel = battle && attacker ? slot(battle.attackerSeat, attacker.slotIndex) : '';
  const toSel = targetUnit ? slot(seat, targetUnit.slotIndex) : wall;
  const originalSel = !battle?.blockedByUid || !declared ? '' : declared.targetUid ? slot(seat, declared.targetSlotIndex ?? 0) : wall;

  useLayoutEffect(() => {
    if (!live) {
      setLanes(null);
      return;
    }
    const measure = () => {
      const a = boxOf(fromSel);
      const t = boxOf(toSel);
      setLanes(a && t ? { attacker: a, target: t, original: originalSel ? boxOf(originalSel) : null } : null);
      setView(window.innerWidth);
    };
    measure();
    // Cards step forward and turn as the battle starts: settle on where they end up
    const timers = [180, 420, 800].map(ms => window.setTimeout(measure, ms));
    window.addEventListener('resize', measure);
    return () => {
      timers.forEach(window.clearTimeout);
      window.removeEventListener('resize', measure);
    };
  }, [live, fromSel, toSel, originalSel]);

  if (!live || !lanes || !battle || !attacker) return null;

  const mine = battle.attackerSeat === humanSeat;
  const blocked = Boolean(battle.blockedByUid);
  const scale = Math.max(0.62, Math.min(1.7, Math.min(view, window.innerHeight * 1.6) / 1280));
  const main = arrowPath(lanes.attacker, lanes.target, scale);
  const missed = lanes.original ? arrowPath(lanes.attacker, lanes.original, scale * 0.7) : null;
  const wallName = state.players[seat].base ? cardName(state.players[seat].base!.cardId) : 'Shields';
  const targetName = targetUnit ? cardName(targetUnit.cardId) : wallName;
  const label = blocked
    ? `${targetName} blocks the attack from ${cardName(attacker.cardId)}`
    : `${cardName(attacker.cardId)} is attacking ${targetName}`;

  const tag = (b: Box, text: string, cls: string) => {
    const above = b.y < window.innerHeight / 2;
    return (
      <span
        className={`gf-combat-tag ${cls}`}
        style={{ left: b.x, top: above ? b.y - b.h / 2 + 12 * scale : b.y + b.h / 2 - 12 * scale, fontSize: Math.max(10, 13 * scale) }}
      >
        {text}
      </span>
    );
  };

  return (
    <div
      className={`gf-combat-arrows ${mine ? 'is-mine' : 'is-foe'} ${blocked ? 'is-blocked' : ''}`}
      data-testid="combat-arrows"
      data-attacker={attacker.uid}
      data-target={targetUid ?? 'player'}
      role="img"
      aria-label={label}
    >
      <svg width="100%" height="100%" aria-hidden="true">
        {missed && (
          <g className="gf-combat-missed" data-testid="combat-arrow-missed">
            <path d={missed.shaft} strokeWidth={5 * scale} strokeDasharray={`${4 * scale} ${14 * scale}`} />
            <path d={missed.head} />
          </g>
        )}
        <g key={toSel} className="gf-combat-arrow" data-testid="combat-arrow">
          <path className="gf-ca-ink" d={main.shaft} strokeWidth={20 * scale} />
          <path className="gf-ca-ink-head" d={main.head} strokeWidth={9 * scale} />
          <path className="gf-ca-body" d={main.shaft} strokeWidth={12 * scale} />
          <path className="gf-ca-flow" d={main.shaft} strokeWidth={4 * scale} strokeDasharray={`${16 * scale} ${16 * scale}`} />
          <path className="gf-ca-head" d={main.head} />
        </g>
      </svg>
      {tag(lanes.attacker, 'ATTACKING', 'is-attacker')}
      {tag(lanes.target, blocked ? 'BLOCKING' : 'TARGET', blocked ? 'is-blocker' : 'is-target')}
    </div>
  );
}
