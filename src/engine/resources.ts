import type { GameState, Seat } from './types.ts';

export const MAX_REGULAR_RESOURCES = 10;
export const MAX_EX_RESOURCES = 5;

export function countRegularResources(state: GameState, seat: Seat): number {
  return state.players[seat].resources.filter(r => !r.isEx).length;
}

export function countExResources(state: GameState, seat: Seat): number {
  return state.players[seat].resources.filter(r => r.isEx).length;
}

export function countTotalResources(state: GameState, seat: Seat): number {
  return state.players[seat].resources.length;
}

export function countActiveResources(state: GameState, seat: Seat): number {
  return state.players[seat].resources.filter(r => !r.rested).length;
}

export function placeResourceFromDeck(state: GameState, seat: Seat, rested = false): boolean {
  const p = state.players[seat];
  if (p.resourceDeckCount <= 0) return false;
  if (countRegularResources(state, seat) >= MAX_REGULAR_RESOURCES) return false;
  p.resourceDeckCount -= 1;
  const uid = `r-${state.nextUid++}`;
  p.resources.push({ uid, isEx: false, rested });
  return true;
}

export function placeExResource(state: GameState, seat: Seat, rested = false): boolean {
  const p = state.players[seat];
  if (countExResources(state, seat) >= MAX_EX_RESOURCES) return false;
  const uid = `exr-${state.nextUid++}`;
  p.resources.push({ uid, isEx: true, rested });
  // GD04-124 9th Tactical Testing Sector: When you place an EX Resource, 1 friendly (Academy) Unit gets AP+2 this turn.
  if (state.turn >= 1 && p.base?.cardId === 'GD04-124') {
    state.triggerQueue.push({
      id: `trg-${state.nextUid++}`,
      seat,
      handler: 'GD04_124_EX_BUFF',
      data: {},
    });
  }
  return true;
}

export function canPayCost(state: GameState, seat: Seat, level: number, cost: number): boolean {
  if (countTotalResources(state, seat) < level) return false;
  if (countActiveResources(state, seat) < cost) return false;
  return true;
}

/**
 * Pays a Resource cost (Q21-Q22):
 * Rests active regular Resources first; uses EX Resources only when needed
 * (spent EX Resources are removed from the game immediately, reducing Lv).
 */
export function payResourceCostDetailed(
  state: GameState,
  seat: Seat,
  cost: number
): { paid: boolean; exSpent: number } {
  if (cost <= 0) return { paid: true, exSpent: 0 };
  if (countActiveResources(state, seat) < cost) return { paid: false, exSpent: 0 };
  const p = state.players[seat];
  let remaining = cost;
  let exSpent = 0;

  // 1. Prefer resting regular active Resources
  for (const r of p.resources) {
    if (remaining <= 0) break;
    if (!r.isEx && !r.rested) {
      r.rested = true;
      remaining -= 1;
    }
  }

  // 2. Spend active EX Resources (removed from game, Q22)
  if (remaining > 0) {
    const kept = [];
    for (const r of p.resources) {
      if (remaining > 0 && r.isEx && !r.rested) {
        remaining -= 1;
        exSpent += 1;
      } else {
        kept.push(r);
      }
    }
    p.resources = kept;
  }

  if (exSpent > 0 && state.turn >= 1) {
    // GD05-018 Gundam Calibarn: When EX Resource exiled -> choose 1 friendly Unit to reduce enemy dmg by 3 this turn.
    for (const u of p.units) {
      if (u.cardId === 'GD05-018') {
        state.triggerQueue.push({
          id: `trg-${state.nextUid++}`,
          seat,
          handler: 'GD05_018_EX_SHIELD',
          data: { sourceUid: u.uid },
        });
      }
    }
  }

  return { paid: remaining === 0, exSpent };
}

export function payResourceCost(state: GameState, seat: Seat, cost: number): boolean {
  return payResourceCostDetailed(state, seat, cost).paid;
}

export function setResourcesActive(state: GameState, seat: Seat, count: number): number {
  const p = state.players[seat];
  let done = 0;
  for (const r of p.resources) {
    if (done >= count) break;
    if (r.rested) {
      r.rested = false;
      done += 1;
    }
  }
  return done;
}
