import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { CARDS } from '../data/cards.ts';
import { TOKENS } from '../data/tokens.ts';
import type { EffectiveUnitStats } from '../engine/types.ts';
import { COLOR_PALETTE, ColorIcon } from './ColorIcon.tsx';
import { getCardArtUrl } from './artManifest.ts';
import { collectCardKeywords } from './keywordGlossary.ts';

export interface ZoomTarget {
  cardId: string;
  rect: { left: number; top: number; width: number; height: number };
  pointerX?: number;
  pointerY?: number;
  pilotCardId?: string | null;
  unitStats?: EffectiveUnitStats | null;
  pointerType: 'mouse' | 'touch';
  /** 'pinned' allows mobile users to tap an underlined card in the log and dismiss by tapping anywhere */
  pinned?: boolean;
  /** Prefer placing preview to the left of the trigger (e.g. inside right-docked Log Drawer) */
  preferLeft?: boolean;
}

interface ZoomContextValue {
  zoom: ZoomTarget | null;
  showZoom: (target: ZoomTarget) => void;
  clearZoom: (opts?: { keepPinned?: boolean }) => void;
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
    setZoom(prev => {
      // Never let a stray mouse hover overwrite an explicitly pinned preview
      if (prev?.pinned && !target.pinned) return prev;
      return target;
    });
  }, []);

  const clearZoom = useCallback((opts?: { keepPinned?: boolean }) => {
    setZoom(prev => (opts?.keepPinned && prev?.pinned ? prev : null));
  }, []);

  // Rule 32: Auto-clear zoom on Escape, window blur, or tapping outside a pinned preview
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoom(null);
    };
    const onBlur = () => setZoom(null);
    const onPointerDown = (e: PointerEvent) => {
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest('[data-log-card-ref="true"]') || targetEl?.closest('[data-testid="card-zoom-overlay"]')) {
        return;
      }
      setZoom(prev => (prev && (prev.pinned || prev.pointerType === 'mouse') ? null : prev));
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', onBlur);
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, []);

  return (
    <ZoomContext.Provider value={{ zoom, showZoom, clearZoom }}>
      {children}
      {zoom && <CardZoomOverlay target={zoom} onClose={() => clearZoom()} />}
    </ZoomContext.Provider>
  );
}

function CardZoomOverlay({ target, onClose }: { target: ZoomTarget; onClose: () => void }) {
  const card = CARDS[target.cardId];
  const token = !card ? TOKENS[target.cardId] : null;
  if (!card && !token) return null;

  const pilot = target.pilotCardId ? CARDS[target.pilotCardId] : null;
  const artUrl = getCardArtUrl(target.cardId);
  const stats = target.unitStats;
  const keywordHelp = collectCardKeywords(card, pilot, stats);

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  const cardW = Math.min(282, vw - 24);
  const kwW = 216;
  const sideBySide = keywordHelp.length > 0 && vw >= cardW + kwW + 38;
  const shellW = sideBySide ? cardW + kwW + 8 : cardW;
  const estH = sideBySide ? Math.min(430, vh - 24) : Math.min(keywordHelp.length > 0 ? 520 : 416, vh - 24);

  // Rule 43: ALWAYS place zoomed card AWAY from the mouse cursor or finger so pointer NEVER blocks card text!
  const px = target.pointerX ?? (target.rect.left + target.rect.width / 2);
  const py = target.pointerY ?? (target.rect.top + target.rect.height / 2);
  const pad = 12;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const rectRight = target.rect.left + target.rect.width;
  const rectBottom = target.rect.top + target.rect.height;

  let kwOnLeft = false;
  let left = pad;
  let top = pad;

  if (target.preferLeft) {
    // Position completely to the left of the right-docked Log Drawer with zero overlap
    const drawerEl = typeof document !== 'undefined' ? document.querySelector('[data-testid="log-drawer"]') : null;
    const anchorLeft = drawerEl ? Math.min(target.rect.left, drawerEl.getBoundingClientRect().left) : target.rect.left;
    kwOnLeft = sideBySide;
    if (anchorLeft - shellW - 14 >= pad) {
      left = anchorLeft - shellW - 14;
      top = clamp(target.rect.top - 40, 52, vh - estH - pad);
    } else if (anchorLeft - cardW - 14 >= pad) {
      left = Math.max(pad, anchorLeft - shellW - 14);
      top = clamp(target.rect.top - 40, 52, vh - estH - pad);
    } else {
      left = Math.max(pad, (vw - shellW) / 2);
      top = Math.max(pad, (vh - estH) / 2);
    }
  } else if (target.pointerType === 'touch') {
    // Touch: place well ABOVE the finger (48px clearance), else well BELOW, else opposite horizontal half!
    const aboveTop = Math.min(target.rect.top, py - 42) - estH - 14;
    const belowTop = Math.max(rectBottom, py + 48) + 14;
    if (aboveTop >= pad) {
      top = aboveTop;
      left = clamp(target.rect.left + target.rect.width / 2 - shellW / 2, pad, vw - shellW - pad);
    } else if (belowTop + estH + pad <= vh) {
      top = belowTop;
      left = clamp(target.rect.left + target.rect.width / 2 - shellW / 2, pad, vw - shellW - pad);
    } else {
      const goRight = px < vw / 2;
      kwOnLeft = sideBySide && !goRight;
      left = goRight ? vw - shellW - pad : pad;
      top = clamp(vh / 2 - estH / 2, pad, vh - estH - pad);
    }
  } else {
    // Desktop hover: place adjacent to the hovered card & cursor with >= 22px gutter so cursor never covers text
    const gutter = 22;
    const rightLeft = Math.max(rectRight + gutter, px + 26);
    const leftLeft = Math.min(target.rect.left - gutter, px - 26) - shellW;
    const aboveTop = Math.min(target.rect.top - 16, py - 26) - estH;
    const belowTop = Math.max(rectBottom + 16, py + 26);
    const centeredTop = clamp(target.rect.top + target.rect.height / 2 - estH / 2, pad, vh - estH - pad);

    if (target.rect.top > vh * 0.65 && aboveTop >= pad) {
      // Bottom hand dock -> float cleanly ABOVE the hand card, away from the cursor below
      top = aboveTop;
      left = clamp(target.rect.left + target.rect.width / 2 - shellW / 2, pad, vw - shellW - pad);
    } else if (px < vw / 2 && rightLeft + shellW + pad <= vw) {
      left = rightLeft;
      top = centeredTop;
    } else if (px >= vw / 2 && leftLeft >= pad) {
      kwOnLeft = sideBySide;
      left = leftLeft;
      top = centeredTop;
    } else if (rightLeft + shellW + pad <= vw) {
      left = rightLeft;
      top = centeredTop;
    } else if (leftLeft >= pad) {
      kwOnLeft = sideBySide;
      left = leftLeft;
      top = centeredTop;
    } else if (aboveTop >= pad) {
      top = aboveTop;
      left = clamp(target.rect.left + target.rect.width / 2 - shellW / 2, pad, vw - shellW - pad);
    } else if (belowTop + estH + pad <= vh) {
      top = belowTop;
      left = clamp(target.rect.left + target.rect.width / 2 - shellW / 2, pad, vw - shellW - pad);
    } else {
      kwOnLeft = sideBySide && px >= vw / 2;
      left = px < vw / 2 ? vw - shellW - pad : pad;
      top = py < vh / 2 ? vh - estH - pad : pad;
    }
  }

  left = clamp(left, pad, Math.max(pad, vw - shellW - pad));
  top = clamp(top, pad, Math.max(pad, vh - estH - pad));

  // Hard Rule 43 guarantee: never let pointer fall inside zoom box when viewport has room on opposite side
  if (!target.pinned && px >= left - 8 && px <= left + shellW + 8 && py >= top - 8 && py <= top + estH + 8) {
    if (vw - shellW - pad - px > px - pad) {
      left = Math.max(pad, vw - shellW - pad);
      kwOnLeft = false;
    } else {
      left = pad;
      kwOnLeft = sideBySide;
    }
    if (px >= left - 8 && px <= left + shellW + 8 && py >= top - 8 && py <= top + estH + 8) {
      top = py < vh / 2 ? Math.max(pad, vh - estH - pad) : pad;
    }
  }

  const color = card?.color ?? 'White';
  const pal = COLOR_PALETTE[color];

  return (
    <div
      className={[
        'gf-zoom-shell',
        sideBySide ? 'is-side-by-side' : 'is-stacked',
        kwOnLeft ? 'is-kw-left' : '',
        target.pinned ? 'is-pinned' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-testid="card-zoom-overlay"
      style={{
        left,
        top,
        width: shellW,
        maxHeight: vh - 24,
      }}
    >
      <div
        className="gf-zoom-overlay"
        style={{
          width: cardW,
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
          <div className="gf-zoom-header-right">
            <span className="gf-zoom-type">{card ? `${card.type} • ${card.id}` : 'TOKEN'}</span>
            {target.pinned && (
              <button
                type="button"
                className="gf-zoom-close-btn"
                aria-label="Close card preview"
                onClick={onClose}
              >
                ×
              </button>
            )}
          </div>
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

      {keywordHelp.length > 0 && (
        <aside className="gf-zoom-kw-panel" data-testid="card-zoom-keywords">
          <div className="gf-zoom-kw-head">KEYWORD GUIDE</div>
          <div className="gf-zoom-kw-list">
            {keywordHelp.map(item => (
              <div key={item.key} className={`gf-zoom-kw-item gf-kw-acc-${item.accent}`}>
                <div className="gf-zoom-kw-term">{item.label}</div>
                <div className="gf-zoom-kw-desc">{item.description}</div>
              </div>
            ))}
          </div>
        </aside>
      )}
    </div>
  );
}
