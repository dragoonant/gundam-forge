import { useEffect, useRef, useState } from 'react';
import { CARDS } from '../data/cards.ts';
import type { LogEvent } from '../engine/types.ts';
import { getCardArtUrl } from './artManifest.ts';

interface FxItem {
  id: number;
  kind: 'banner' | 'beam' | 'impact' | 'shield' | 'burst' | 'link' | 'explode' | 'heal';
  label: string;
  sub?: string;
  cardId?: string;
  accent: string;
  seat: 0 | 1;
}

export function BattleFxLayer({
  log,
  speed,
}: {
  log: LogEvent[];
  speed: 'full' | 'quick' | 'instant';
}) {
  const [items, setItems] = useState<FxItem[]>([]);
  const lastSeqRef = useRef(0);
  const nextIdRef = useRef(1);

  useEffect(() => {
    if (log.length === 0) {
      lastSeqRef.current = 0;
      return;
    }
    const fresh = log.filter(ev => ev.seq > lastSeqRef.current);
    if (fresh.length === 0) return;
    lastSeqRef.current = fresh[fresh.length - 1].seq;
    if (speed === 'instant') return;

    const spawned: FxItem[] = [];
    for (const ev of fresh.slice(-4)) {
      const def = ev.cardId ? CARDS[ev.cardId] : null;
      if (ev.type === 'LINK_ACTIVATE') {
        spawned.push({
          id: nextIdRef.current++,
          kind: 'link',
          label: 'LINK UNIT ACTIVATED!',
          sub: ev.message,
          cardId: ev.targetCardId ?? ev.cardId,
          accent: '#facc15',
          seat: ev.seat,
        });
      } else if (ev.type === 'BURST_TRIGGER') {
        spawned.push({
          id: nextIdRef.current++,
          kind: 'burst',
          label: 'SHIELD BURST!',
          sub: def?.name ?? ev.message,
          cardId: ev.cardId,
          accent: '#38bdf8',
          seat: ev.seat,
        });
      } else if (ev.type === 'ATTACK_DECLARE') {
        spawned.push({
          id: nextIdRef.current++,
          kind: 'beam',
          label: `${def?.name ?? 'UNIT'} ATTACKS!`,
          cardId: ev.cardId,
          accent: ev.seat === 0 ? '#38bdf8' : '#fb7185',
          seat: ev.seat,
        });
      } else if (ev.type === 'SHIELD_BREAK') {
        spawned.push({
          id: nextIdRef.current++,
          kind: 'shield',
          label: 'SHIELD SHATTERED!',
          sub: def?.name,
          cardId: ev.cardId,
          accent: '#f97316',
          seat: ev.seat,
        });
      } else if (ev.type === 'UNIT_DESTROY' || ev.type === 'BASE_DESTROY') {
        spawned.push({
          id: nextIdRef.current++,
          kind: 'explode',
          label: ev.type === 'BASE_DESTROY' ? 'BASE DESTROYED!' : 'UNIT DESTROYED!',
          sub: def?.name,
          accent: '#ef4444',
          seat: ev.seat,
        });
      } else if (ev.type === 'COMMAND_PLAY') {
        spawned.push({
          id: nextIdRef.current++,
          kind: 'banner',
          label: def?.name ?? 'COMMAND',
          sub: 'COMMAND ACTIVATED',
          cardId: ev.cardId,
          accent: '#c084fc',
          seat: ev.seat,
        });
      } else if (ev.type === 'DAMAGE_UNIT' && (ev.amount ?? 0) > 0) {
        spawned.push({
          id: nextIdRef.current++,
          kind: 'impact',
          label: `-${ev.amount} DMG`,
          accent: '#fb7185',
          seat: ev.seat,
        });
      } else if (ev.type === 'UNIT_RECOVER' && (ev.amount ?? 0) > 0) {
        spawned.push({
          id: nextIdRef.current++,
          kind: 'heal',
          label: `+${ev.amount} REPAIR`,
          accent: '#4ade80',
          seat: ev.seat,
        });
      }
    }

    if (spawned.length === 0) return;
    const ttl = speed === 'quick' ? 520 : 950;
    setItems(prev => [...prev.slice(-3), ...spawned]);
    const ids = new Set(spawned.map(x => x.id));
    const timer = window.setTimeout(() => {
      setItems(prev => prev.filter(x => !ids.has(x.id)));
    }, ttl);
    return () => window.clearTimeout(timer);
  }, [log, speed]);

  if (items.length === 0) return null;

  return (
    <div className="gf-fx-layer" aria-hidden="true">
      {items.map(fx => {
        const art = fx.cardId ? getCardArtUrl(fx.cardId) : null;
        if (fx.kind === 'beam') {
          return (
            <div key={fx.id} className={`gf-fx-beam gf-fx-seat-${fx.seat}`} style={{ ['--fx-accent' as string]: fx.accent }}>
              <div className="gf-fx-beam-line" />
              <div className="gf-fx-beam-tag">{fx.label}</div>
            </div>
          );
        }
        if (fx.kind === 'impact' || fx.kind === 'heal') {
          return (
            <div key={fx.id} className={`gf-fx-pop gf-fx-seat-${fx.seat}`} style={{ color: fx.accent }}>
              {fx.label}
            </div>
          );
        }
        return (
          <div key={fx.id} className={`gf-fx-cutin gf-fx-${fx.kind}`} style={{ ['--fx-accent' as string]: fx.accent }}>
            {art && <img className="gf-fx-cutin-art" src={art} alt="" draggable={false} />}
            <div className="gf-fx-cutin-body">
              <div className="gf-fx-cutin-title">{fx.label}</div>
              {fx.sub && <div className="gf-fx-cutin-sub">{fx.sub}</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
