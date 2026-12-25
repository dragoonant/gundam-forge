import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { CARDS } from '../data/cards.ts';
import { TOKENS } from '../data/tokens.ts';
import type { EffectiveUnitStats } from '../engine/types.ts';
import { COLOR_PALETTE, ColorIcon } from './ColorIcon.tsx';
import { getCardArtUrl } from './artManifest.ts';

export interface ZoomTarget {
  cardId: string;
  rect: { left: number; top: number; width: number; height: number };
  pilotCardId?: string | null;
  unitStats?: EffectiveUnitStats | null;
  pointerType: 'mouse' | 'touch';
}

interface ZoomContextValue {
  zoom: ZoomTarget | null;
  showZoom: (target: ZoomTarget) => void;
  clearZoom: () => void;
}

const ZoomContext = createContext<ZoomContextValue>({
  zoom: null,
  showZoom: () => {},
  clearZoom: () => {},
});

export function useCardZoom() {
  return useContext(ZoomContext);
}

export function CardZoomProvider({ children }: { children: React.ReactNode }) {
  const [zoom, setZoom] = useState<ZoomTarget | null>(null);

  const showZoom = useCallback((target: ZoomTarget) => {
    setZoom(target);
  }, []);

  const clearZoom = useCallback(() => {
    setZoom(null);
  }, []);

  // Rule 32: Auto-clear zoom on Escape, window blur, or scroll
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoom(null);
    };
    const onBlur = () => setZoom(null);
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  return (
    <ZoomContext.Provider value={{ zoom, showZoom, clearZoom }}>
      {children}
      {zoom && <CardZoomOverlay target={zoom} />}
    </ZoomContext.Provider>
  );
}

function CardZoomOverlay({ target }: { target: ZoomTarget }) {
  const card = CARDS[target.cardId];
  const token = !card ? TOKENS[target.cardId] : null;
  if (!card && !token) return null;

  const pilot = target.pilotCardId ? CARDS[target.pilotCardId] : null;
  const artUrl = getCardArtUrl(target.cardId);

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  const zW = Math.min(286, vw - 24);
  const zH = Math.min(416, vh - 24);

  // Rule 32: Enlarge in place under pointer (growing upward for bottom cards),
  // or offset away from held touch point so finger never covers text!
  let left = target.rect.left + target.rect.width / 2 - zW / 2;
  let top = target.rect.top + target.rect.height / 2 - zH / 2;

  if (target.pointerType === 'touch') {
    // Prefer placing above the touched card, else to the side
    if (target.rect.top - zH - 14 >= 12) {
      top = target.rect.top - zH - 14;
    } else if (target.rect.left + target.rect.width + 14 + zW <= vw - 12) {
      left = target.rect.left + target.rect.width + 14;
    } else if (target.rect.left - 14 - zW >= 12) {
      left = target.rect.left - 14 - zW;
    } else {
      top = Math.max(12, target.rect.top - zH * 0.65);
    }
  } else {
    // Mouse: grow upward if near bottom edge (hand cards)
    if (target.rect.top > vh * 0.55) {
      top = target.rect.top + target.rect.height - zH;
    }
  }

  left = Math.max(12, Math.min(vw - zW - 12, left));
  top = Math.max(12, Math.min(vh - zH - 12, top));

  const color = card?.color ?? 'White';
  const pal = COLOR_PALETTE[color];
  const stats = target.unitStats;

  return (
    <div
      className="gf-zoom-overlay"
      data-testid="card-zoom-overlay"
      style={{
        left,
        top,
        width: zW,
        ['--card-accent' as string]: pal.main,
        ['--card-light' as string]: pal.light,
      }}
    >
      <div className="gf-zoom-header">
        <div className="gf-zoom-badges">
          {card && (
            <>
              <span className="gf-hex-badge gf-lv">LV {card.level}</span>
              <span className="gf-hex-badge gf-cost">C {card.cost}</span>
            </>
          )}
          {card && <ColorIcon color={card.color} size={18} />}
        </div>
        <span className="gf-zoom-type">{card ? `${card.type} • ${card.id}` : 'TOKEN'}</span>
      </div>

      <div className="gf-zoom-art">
        {artUrl ? (
          <img src={artUrl} alt={card?.name ?? token?.name ?? ''} draggable={false} />
        ) : (
          <div className="gf-art-fallback" style={{ background: `linear-gradient(135deg, ${pal.dark}, ${pal.main})` }}>
            <span className="gf-art-fallback-code">{target.cardId}</span>
            <span className="gf-art-fallback-name">{card?.name ?? token?.name}</span>
          </div>
        )}
        {stats?.isLinked && <div className="gf-zoom-link-ribbon">LINK UNIT ACTIVE</div>}
      </div>

      <div className="gf-zoom-title">{card?.name ?? token?.name}</div>

      <div className="gf-zoom-meta">
        {(card?.traits ?? token?.traits ?? []).map(t => (
          <span key={t} className="gf-trait-chip">
            {t}
          </span>
        ))}
        {card && card.linkReqs.length > 0 && (
          <span className="gf-link-chip">
            LINK: {card.linkReqs.map(r => (r.kind === 'trait' ? `(${r.value})` : `[${r.value}]`)).join(' / ')}
          </span>
        )}
      </div>

      <div className="gf-zoom-rules">{card ? card.summary : 'Unit token deployed by card effect.'}</div>

      {pilot && (
        <div className="gf-zoom-pilot-box">
          <div className="gf-zoom-pilot-head">
            PAIRED PILOT: <strong>{pilot.commandPilotName ?? pilot.name}</strong> (+{pilot.ap} AP / +{pilot.hp} HP)
          </div>
          <div className="gf-zoom-pilot-text">{pilot.summary}</div>
        </div>
      )}

      <div className="gf-zoom-footer">
        {stats ? (
          <>
            <span className="gf-stat-pill gf-ap">AP {stats.ap}</span>
            <span className="gf-stat-pill gf-hp">
              HP {stats.currentHp}/{stats.maxHp}
            </span>
          </>
        ) : card ? (
          card.type === 'PILOT' || card.commandPilotName ? (
            <>
              <span className="gf-stat-pill gf-ap">+{card.ap} AP</span>
              <span className="gf-stat-pill gf-hp">+{card.hp} HP</span>
            </>
          ) : card.type === 'BASE' ? (
            <span className="gf-stat-pill gf-hp">BASE HP {card.hp}</span>
          ) : card.type === 'UNIT' ? (
            <>
              <span className="gf-stat-pill gf-ap">AP {card.ap}</span>
              <span className="gf-stat-pill gf-hp">HP {card.hp}</span>
            </>
          ) : (
            <span className="gf-stat-pill gf-cmd">{card.timings.join(' / ') || 'COMMAND'}</span>
          )
        ) : token ? (
          <>
            <span className="gf-stat-pill gf-ap">AP {token.ap}</span>
            <span className="gf-stat-pill gf-hp">HP {token.hp}</span>
          </>
        ) : null}
      </div>
    </div>
  );
}
