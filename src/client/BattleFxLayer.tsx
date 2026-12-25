import { useCallback, useEffect, useRef, useState } from 'react';
import { CARDS } from '../data/cards.ts';
import { TOKENS } from '../data/tokens.ts';
import type { LogEvent, Seat } from '../engine/types.ts';
import { getCardArtUrl } from './artManifest.ts';

interface Point {
  x: number;
  y: number;
}

type AttackStyle = 'beam' | 'twin-beam' | 'melee';
type ExplosionVariant = 'supernova' | 'bisect' | 'chain' | 'emp';

type FxItem =
  | {
      id: number;
      kind: 'banner';
      kicker: string;
      title: string;
      targetName?: string;
      outcome?: string;
      cardId?: string;
      targetCardId?: string;
      accent: string;
      seat: Seat;
      expiresAt: number;
    }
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
      kind: 'tether';
      from: Point;
      to: Point;
      accent: string;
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
      expiresAt: number;
    };

function cardName(id?: string): string {
  if (!id) return '';
  return CARDS[id]?.name ?? TOKENS[id]?.name ?? id;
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
  onBoardShake,
}: {
  log: LogEvent[];
  speed: 'full' | 'quick' | 'instant';
  humanSeat: Seat;
  onBoardShake?: () => void;
}) {
  const [items, setItems] = useState<FxItem[]>([]);
  const lastSeqRef = useRef(0);
  const nextIdRef = useRef(1);
  // Track recently played Command so its target resolution upgrades into a clear outcome banner!
  const recentCmdRef = useRef<{ cardId: string; seat: Seat; at: number } | null>(null);

  const dismissBanner = useCallback((id: number) => {
    setItems(prev => prev.filter(x => x.id !== id));
  }, []);

  // Deterministic sweeper: NEVER gets cancelled when new log events arrive!
  useEffect(() => {
    if (items.length === 0) return;
    const interval = window.setInterval(() => {
      const now = Date.now();
      setItems(prev => {
        const next = prev.filter(x => x.expiresAt > now);
        return next.length === prev.length ? prev : next;
      });
    }, 80);
    return () => window.clearInterval(interval);
  }, [items.length > 0]);

  useEffect(() => {
    if (log.length === 0) {
      lastSeqRef.current = 0;
      setItems([]);
      return;
    }
    const fresh = log.filter(ev => ev.seq > lastSeqRef.current);
    if (fresh.length === 0) return;
    lastSeqRef.current = fresh[fresh.length - 1].seq;
    if (speed === 'instant') return;

    const now = Date.now();
    const scale = speed === 'quick' ? 0.62 : 1.0;
    const spawned: FxItem[] = [];
    let shouldShake = false;

    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
    const centerPoint: Point = { x: vw * 0.5, y: vh * 0.44 };

    // Pre-scan batch: if COMMAND_PLAY and its targeted resolution arrived in the SAME batch, merge them!
    const batchResolutionForCmd = new Map<string, LogEvent>();
    for (const ev of fresh) {
      const src = ev.sourceCardId ?? (ev.via && CARDS[ev.via] ? ev.via : undefined);
      if (
        src &&
        (ev.type === 'BUFF_STAT' ||
          ev.type === 'DAMAGE_UNIT' ||
          ev.type === 'REST_UNIT' ||
          ev.type === 'UNIT_BOUNCE' ||
          ev.type === 'UNIT_DESTROY')
      ) {
        batchResolutionForCmd.set(src, ev);
      }
    }

    for (const ev of fresh.slice(-8)) {
      const actorTag = ev.seat === humanSeat ? 'YOUR' : 'ENEMY';

      if (ev.type === 'UNIT_DEPLOY' || ev.type === 'TOKEN_DEPLOY') {
        const at = getZoneCenter(ev.seat, 'unit', ev.slotIndex, humanSeat);
        spawned.push({
          id: nextIdRef.current++,
          kind: 'deploy',
          at,
          accent: ev.seat === humanSeat ? '#38bdf8' : '#fb7185',
          label: 'DEPLOY',
          expiresAt: now + Math.round(680 * scale),
        });
      } else if (ev.type === 'BASE_DEPLOY') {
        const at = getZoneCenter(ev.seat, 'base', undefined, humanSeat);
        spawned.push({
          id: nextIdRef.current++,
          kind: 'deploy',
          at,
          accent: '#38bdf8',
          label: 'BASE ONLINE',
          expiresAt: now + Math.round(780 * scale),
        });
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
          expiresAt: now + Math.round(820 * scale),
        });
        if (isLink) {
          spawned.push({
            id: nextIdRef.current++,
            kind: 'banner',
            kicker: `${actorTag} LINK UNIT`,
            title: `${cardName(ev.cardId)} + ${cardName(ev.targetCardId)}`,
            outcome: ev.detail ?? 'Link Unit Activated — can attack immediately!',
            cardId: ev.cardId,
            targetCardId: ev.targetCardId,
            accent: '#facc15',
            seat: ev.seat,
            expiresAt: now + Math.round(1350 * scale),
          });
        }
      } else if (ev.type === 'COMMAND_PLAY') {
        if (ev.cardId) {
          recentCmdRef.current = { cardId: ev.cardId, seat: ev.seat, at: now };
        }
        const merged = ev.cardId ? batchResolutionForCmd.get(ev.cardId) : undefined;
        const targetId = merged?.targetCardId;
        const outcomeText = merged?.detail ?? merged?.message ?? ev.detail ?? CARDS[ev.cardId ?? '']?.summary ?? 'Effect activated';
        spawned.push({
          id: nextIdRef.current++,
          kind: 'banner',
          kicker: `${actorTag} COMMAND`,
          title: cardName(ev.cardId) || 'Command',
          targetName: targetId ? cardName(targetId) : undefined,
          outcome: outcomeText,
          cardId: ev.cardId,
          targetCardId: targetId,
          accent: '#c084fc',
          seat: ev.seat,
          expiresAt: now + Math.round(1750 * scale),
        });
        if (merged && merged.targetSeat !== undefined) {
          const to = getZoneCenter(merged.targetSeat, merged.targetZone ?? 'unit', merged.targetSlotIndex, humanSeat);
          spawned.push({
            id: nextIdRef.current++,
            kind: 'tether',
            from: centerPoint,
            to,
            accent: '#c084fc',
            expiresAt: now + Math.round(760 * scale),
          });
        }
      } else if (ev.type === 'BURST_TRIGGER') {
        spawned.push({
          id: nextIdRef.current++,
          kind: 'banner',
          kicker: `${actorTag} SHIELD BURST`,
          title: cardName(ev.cardId) || 'Burst',
          outcome: CARDS[ev.cardId ?? '']?.summary ?? ev.message,
          cardId: ev.cardId,
          accent: '#38bdf8',
          seat: ev.seat,
          expiresAt: now + Math.round(1650 * scale),
        });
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
          expiresAt: now + Math.round(720 * scale),
        });
      } else if (ev.type === 'BLOCK_DECLARE') {
        const at = getZoneCenter(ev.seat, 'unit', ev.slotIndex, humanSeat);
        spawned.push({
          id: nextIdRef.current++,
          kind: 'blocker-wall',
          at,
          accent: '#38bdf8',
          expiresAt: now + Math.round(720 * scale),
        });
        spawned.push({
          id: nextIdRef.current++,
          kind: 'pop',
          at,
          text: 'BLOCKED!',
          accent: '#38bdf8',
          expiresAt: now + Math.round(780 * scale),
        });
      } else if (ev.type === 'BUFF_STAT' || ev.type === 'REST_UNIT' || ev.type === 'UNIT_BOUNCE') {
        const srcId = ev.sourceCardId ?? (ev.via && CARDS[ev.via] ? ev.via : undefined);
        const targetSeat: Seat = ev.targetSeat ?? ev.seat;
        const at = getZoneCenter(targetSeat, ev.targetZone ?? 'unit', ev.targetSlotIndex ?? ev.slotIndex, humanSeat);

        // Floating crisp indicator right on the affected card slot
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

        spawned.push({
          id: nextIdRef.current++,
          kind: 'pop',
          at,
          text: popText,
          accent: popAccent,
          expiresAt: now + Math.round(920 * scale),
        });

        // If this resolved a Command/Ability played in an earlier tick (after target modal!), show clear resolution card!
        const alreadyMergedInBatch = Boolean(srcId && fresh.some(x => x.type === 'COMMAND_PLAY' && x.cardId === srcId));
        if (srcId && !alreadyMergedInBatch) {
          const isCmd = CARDS[srcId]?.type === 'COMMAND';
          const srcSeat = recentCmdRef.current?.cardId === srcId ? recentCmdRef.current.seat : ev.seat;
          spawned.push({
            id: nextIdRef.current++,
            kind: 'tether',
            from: centerPoint,
            to: at,
            accent: isCmd ? '#c084fc' : '#facc15',
            expiresAt: now + Math.round(720 * scale),
          });
          spawned.push({
            id: nextIdRef.current++,
            kind: 'banner',
            kicker: `${srcSeat === humanSeat ? 'YOUR' : 'ENEMY'} ${isCmd ? 'COMMAND RESOLVED' : 'EFFECT RESOLVED'}`,
            title: cardName(srcId),
            targetName: cardName(ev.targetCardId ?? ev.cardId),
            outcome: ev.detail ?? ev.message,
            cardId: srcId,
            targetCardId: ev.targetCardId ?? ev.cardId,
            accent: isCmd ? '#c084fc' : '#facc15',
            seat: srcSeat,
            expiresAt: now + Math.round(1750 * scale),
          });
        }
      } else if (ev.type === 'DAMAGE_UNIT' && (ev.amount ?? 0) > 0) {
        const targetSeat: Seat = ev.targetSeat ?? ev.seat;
        const at = getZoneCenter(targetSeat, 'unit', ev.targetSlotIndex ?? ev.slotIndex, humanSeat);
        spawned.push({
          id: nextIdRef.current++,
          kind: 'pop',
          at,
          text: `-${ev.amount} DMG`,
          accent: '#fb7185',
          expiresAt: now + Math.round(820 * scale),
        });

        const srcId = ev.sourceCardId ?? (ev.via && CARDS[ev.via] ? ev.via : undefined);
        const alreadyMergedInBatch = Boolean(srcId && fresh.some(x => x.type === 'COMMAND_PLAY' && x.cardId === srcId));
        if (srcId && CARDS[srcId]?.type === 'COMMAND' && !alreadyMergedInBatch) {
          const srcSeat = recentCmdRef.current?.cardId === srcId ? recentCmdRef.current.seat : (targetSeat === 0 ? 1 : 0);
          spawned.push({
            id: nextIdRef.current++,
            kind: 'tether',
            from: centerPoint,
            to: at,
            accent: '#ef4444',
            expiresAt: now + Math.round(700 * scale),
          });
          spawned.push({
            id: nextIdRef.current++,
            kind: 'banner',
            kicker: `${srcSeat === humanSeat ? 'YOUR' : 'ENEMY'} COMMAND RESOLVED`,
            title: cardName(srcId),
            targetName: cardName(ev.targetCardId ?? ev.cardId),
            outcome: ev.detail ?? `Dealt ${ev.amount} damage`,
            cardId: srcId,
            targetCardId: ev.targetCardId ?? ev.cardId,
            accent: '#ef4444',
            seat: srcSeat,
            expiresAt: now + Math.round(1650 * scale),
          });
        }
      } else if (ev.type === 'UNIT_RECOVER' && (ev.amount ?? 0) > 0) {
        const at = getZoneCenter(ev.seat, 'unit', ev.slotIndex, humanSeat);
        spawned.push({
          id: nextIdRef.current++,
          kind: 'pop',
          at,
          text: `+${ev.amount} HP`,
          accent: '#4ade80',
          expiresAt: now + Math.round(820 * scale),
        });
      } else if (ev.type === 'SHIELD_BREAK') {
        const at = getZoneCenter(ev.targetSeat ?? ev.seat, 'shield', undefined, humanSeat);
        shouldShake = true;
        spawned.push({
          id: nextIdRef.current++,
          kind: 'shield-shatter',
          at,
          accent: '#38bdf8',
          expiresAt: now + Math.round(820 * scale),
        });
        spawned.push({
          id: nextIdRef.current++,
          kind: 'banner',
          kicker: 'SHIELD SHATTERED',
          title: cardName(ev.cardId) || 'Shield Broken',
          outcome: `${ev.seat === humanSeat ? 'Your' : 'Enemy'} Shield destroyed!`,
          cardId: ev.cardId,
          accent: '#f97316',
          seat: ev.seat,
          expiresAt: now + Math.round(1450 * scale),
        });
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
          expiresAt: now + Math.round(920 * scale),
        });
        // Show concise outcome banner only for effect/base destroys or if no recent banner
        if (ev.sourceCardId && CARDS[ev.sourceCardId]?.type === 'COMMAND') {
          spawned.push({
            id: nextIdRef.current++,
            kind: 'banner',
            kicker: 'UNIT DESTROYED',
            title: cardName(ev.sourceCardId),
            targetName: cardName(ev.cardId),
            outcome: ev.detail ?? `${cardName(ev.cardId)} destroyed!`,
            cardId: ev.sourceCardId,
            targetCardId: ev.cardId,
            accent: '#ef4444',
            seat: ev.seat,
            expiresAt: now + Math.round(1500 * scale),
          });
        }
      }
    }

    if (shouldShake) onBoardShake?.();
    if (spawned.length === 0) return;

    setItems(prev => {
      // Keep at most 1 active top banner (newest replaces old so banners never pile up!) + up to 10 spatial FX
      const newBanners = spawned.filter(x => x.kind === 'banner');
      const newSpatial = spawned.filter(x => x.kind !== 'banner');
      const keptBanners = newBanners.length > 0 ? newBanners.slice(-1) : prev.filter(x => x.kind === 'banner').slice(-1);
      const keptSpatial = [...prev.filter(x => x.kind !== 'banner').slice(-8), ...newSpatial];
      return [...keptBanners, ...keptSpatial];
    });
  }, [log, speed, humanSeat, onBoardShake]);

  if (items.length === 0) return null;

  const banners = items.filter((x): x is Extract<FxItem, { kind: 'banner' }> => x.kind === 'banner');
  const spatial = items.filter(x => x.kind !== 'banner');

  return (
    <div className="gf-fx-layer" aria-hidden="true">
      {/* SVG Layer for exact slot-to-slot Beams, Saber Slashes, and Targeting Tethers */}
      <svg className="gf-fx-svg" width="100%" height="100%">
        {spatial.map(fx => {
          if (fx.kind === 'tether') {
            return (
              <g key={fx.id} className="gf-fx-tether-group">
                <line
                  x1={fx.from.x}
                  y1={fx.from.y}
                  x2={fx.to.x}
                  y2={fx.to.y}
                  stroke={fx.accent}
                  strokeWidth="4"
                  strokeDasharray="10 6"
                  className="gf-fx-tether-line"
                />
                <circle cx={fx.to.x} cy={fx.to.y} r="28" fill="none" stroke={fx.accent} strokeWidth="3" className="gf-fx-target-reticle" />
              </g>
            );
          }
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
                {/* Motion dash line from attacker to target */}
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
                {/* Anime diagonal Beam-Saber X-Slash right across target */}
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

      {/* Spatial DOM FX (Explosions, Deploy Rings, Blocker Walls, Shield Shatters, Stat Pops) */}
      {spatial.map(fx => {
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
              className="gf-fx-pop-at"
              style={{ left: fx.at.x, top: fx.at.y, color: fx.accent }}
            >
              {fx.text}
            </div>
          );
        }
        return null;
      })}

      {/* Resolution Banner Tray (Top-Center, Auto-Dismisses Cleanly + Click-to-Dismiss) */}
      {banners.length > 0 && (
        <div className="gf-fx-banner-tray">
          {banners.map(b => {
            const art = b.cardId ? getCardArtUrl(b.cardId) : null;
            const targetArt = b.targetCardId && b.targetCardId !== b.cardId ? getCardArtUrl(b.targetCardId) : null;
            return (
              <div
                key={b.id}
                className="gf-fx-cutin"
                data-testid="fx-resolution-banner"
                style={{ ['--fx-accent' as string]: b.accent }}
                onClick={() => dismissBanner(b.id)}
              >
                {art && <img className="gf-fx-cutin-art" src={art} alt="" draggable={false} />}
                <div className="gf-fx-cutin-body">
                  <div className="gf-fx-cutin-kicker">{b.kicker}</div>
                  <div className="gf-fx-cutin-title">
                    {b.title}
                    {b.targetName && (
                      <span className="gf-fx-cutin-arrow"> → {b.targetName}</span>
                    )}
                  </div>
                  {b.outcome && <div className="gf-fx-cutin-sub">{b.outcome}</div>}
                </div>
                {targetArt && <img className="gf-fx-cutin-target-art" src={targetArt} alt="" draggable={false} />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
