import React, { useEffect, useRef } from 'react';
import { CARDS } from '../data/cards.ts';
import { TOKENS } from '../data/tokens.ts';
import type { EffectiveUnitStats } from '../engine/types.ts';
import { COLOR_PALETTE, ColorIcon } from './ColorIcon.tsx';
import { useCardZoom } from './CardZoom.tsx';
import { getCardArtUrl } from './artManifest.ts';

export interface CardFaceProps {
  cardId: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'slot';
  unitStats?: EffectiveUnitStats | null;
  pilotCardId?: string | null;
  rested?: boolean;
  damage?: number;
  playable?: boolean;
  selected?: boolean;
  targetable?: boolean;
  dimmed?: boolean;
  badgeText?: string;
  countBadge?: number;
  disableZoom?: boolean;
  className?: string;
  onClick?: (e: React.MouseEvent) => void;
  onPointerDown?: (e: React.PointerEvent) => void;
}

export function CardFace({
  cardId,
  size = 'md',
  unitStats,
  pilotCardId,
  rested = false,
  damage = 0,
  playable = false,
  selected = false,
  targetable = false,
  dimmed = false,
  badgeText,
  countBadge,
  disableZoom = false,
  className = '',
  onClick,
  onPointerDown,
}: CardFaceProps) {
  const { showZoom, clearZoom } = useCardZoom();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdFiredRef = useRef(false);
  const hoveredRef = useRef(false);
  const suppressClickUntilRef = useRef(0);

  const card = CARDS[cardId];
  const token = !card ? TOKENS[cardId] : null;
  const artUrl = getCardArtUrl(cardId);
  const color = card?.color ?? 'White';
  const pal = COLOR_PALETTE[color];

  const cancelHold = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (holdFiredRef.current) {
      holdFiredRef.current = false;
      clearZoom();
    }
  };

  useEffect(() => {
    return () => {
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
      }
      if (hoveredRef.current || holdFiredRef.current) {
        hoveredRef.current = false;
        holdFiredRef.current = false;
        clearZoom();
      }
    };
  }, [clearZoom]);

  // Rule 32: Mouse hover zoom strictly on pointerType === 'mouse' (never synthetic touch mouseenter!)
  const handlePointerEnter = (e: React.PointerEvent) => {
    if (disableZoom || e.pointerType !== 'mouse' || !rootRef.current) return;
    hoveredRef.current = true;
    const r = rootRef.current.getBoundingClientRect();
    showZoom({
      cardId,
      rect: { left: r.left, top: r.top, width: r.width, height: r.height },
      pointerX: e.clientX,
      pointerY: e.clientY,
      pilotCardId,
      unitStats,
      pointerType: 'mouse',
    });
  };

  const handlePointerLeave = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    hoveredRef.current = false;
    clearZoom();
  };

  // Rule 32: Touch tap-and-hold (~380ms with <10px move) zooms in place, dismisses on release/move/cancel
  const handlePointerDown = (e: React.PointerEvent) => {
    if (!disableZoom && e.pointerType !== 'mouse' && rootRef.current) {
      const startX = e.clientX;
      const startY = e.clientY;
      holdFiredRef.current = false;

      const onWinMove = (me: PointerEvent) => {
        if (Math.hypot(me.clientX - startX, me.clientY - startY) > 10) {
          cleanup();
          cancelHold();
        }
      };
      const onWinUp = () => {
        if (holdFiredRef.current) {
          suppressClickUntilRef.current = performance.now() + 350;
        }
        cleanup();
        cancelHold();
      };
      const cleanup = () => {
        window.removeEventListener('pointermove', onWinMove);
        window.removeEventListener('pointerup', onWinUp);
        window.removeEventListener('pointercancel', onWinUp);
      };

      window.addEventListener('pointermove', onWinMove);
      window.addEventListener('pointerup', onWinUp);
      window.addEventListener('pointercancel', onWinUp);

      holdTimerRef.current = window.setTimeout(() => {
        holdTimerRef.current = null;
        if (!rootRef.current) return;
        holdFiredRef.current = true;
        const r = rootRef.current.getBoundingClientRect();
        showZoom({
          cardId,
          rect: { left: r.left, top: r.top, width: r.width, height: r.height },
          pointerX: startX,
          pointerY: startY,
          pilotCardId,
          unitStats,
          pointerType: 'touch',
        });
      }, 380);
    }

    onPointerDown?.(e);
  };

  const handleClick = (e: React.MouseEvent) => {
    if (performance.now() < suppressClickUntilRef.current) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    onClick?.(e);
  };

  const displayName = card?.name ?? token?.name ?? cardId;
  const apVal = unitStats ? unitStats.ap : card ? card.ap : token?.ap ?? 0;
  const hpVal = unitStats ? unitStats.currentHp : card ? card.hp : token?.hp ?? 0;
  const isPilotLike = card?.type === 'PILOT' || Boolean(card?.commandPilotName);
  const pilotDef = pilotCardId ? CARDS[pilotCardId] : null;

  const keywords: string[] = [];
  if (unitStats) {
    if (unitStats.keywords.blocker) keywords.push('BLK');
    if (unitStats.keywords.firstStrike) keywords.push('1ST');
    if (unitStats.keywords.highManeuver) keywords.push('HM');
    if (unitStats.keywords.suppression) keywords.push('SUPP');
    if (unitStats.keywords.breach > 0) keywords.push(`BR${unitStats.keywords.breach}`);
    if (unitStats.keywords.repair > 0) keywords.push(`RP${unitStats.keywords.repair}`);
    if (unitStats.keywords.support > 0) keywords.push(`SPT${unitStats.keywords.support}`);
  } else if (card) {
    for (const kw of card.keywords) {
      if (kw.name === 'Blocker') keywords.push('BLK');
      if (kw.name === 'First Strike') keywords.push('1ST');
      if (kw.name === 'High-Maneuver') keywords.push('HM');
      if (kw.name === 'Suppression') keywords.push('SUPP');
      if (kw.name === 'Breach') keywords.push(`BR${kw.amount ?? 1}`);
      if (kw.name === 'Repair') keywords.push(`RP${kw.amount ?? 1}`);
      if (kw.name === 'Support') keywords.push(`SPT${kw.amount ?? 1}`);
    }
    if (card.timings.includes('Burst')) keywords.push('BURST');
  }

  return (
    <div
      ref={rootRef}
      data-card-id={cardId}
      className={[
        'gf-card',
        `gf-card-${size}`,
        rested ? 'is-rested' : '',
        playable ? 'is-playable' : '',
        selected ? 'is-selected' : '',
        targetable ? 'is-targetable' : '',
        dimmed ? 'is-dimmed' : '',
        unitStats?.isLinked ? 'is-linked' : '',
        card?.rarity === 'LR' ? 'is-rare' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        ['--card-accent' as string]: pal.main,
        ['--card-light' as string]: pal.light,
        ['--card-dark' as string]: pal.dark,
      }}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
    >
      <div className="gf-card-top">
        {card ? (
          <div className="gf-card-cost-group">
            <span className="gf-mini-lv">{card.level}</span>
            <span className="gf-mini-cost">{card.cost}</span>
          </div>
        ) : (
          <span className="gf-mini-lv">TK</span>
        )}
        <span className="gf-card-kind-tag">{card ? card.type.slice(0, 3) : 'TOK'}</span>
        {card && <ColorIcon color={card.color} size={size === 'xs' ? 12 : 14} />}
      </div>

      <div className="gf-card-art-frame">
        {artUrl ? (
          <img src={artUrl} alt={displayName} draggable={false} />
        ) : (
          <div className="gf-art-placeholder" style={{ background: `linear-gradient(145deg, ${pal.dark}, ${pal.main})` }}>
            <div className="gf-art-placeholder-v" />
            <span>{cardId}</span>
          </div>
        )}
        {damage > 0 && <div className="gf-damage-chip">-{damage}</div>}
        {countBadge !== undefined && countBadge > 1 && <div className="gf-count-badge">×{countBadge}</div>}
        {badgeText && <div className="gf-status-ribbon">{badgeText}</div>}
        {unitStats?.isLinked && <div className="gf-link-flash-tag">LINK</div>}
      </div>

      <div className="gf-card-name">{displayName}</div>

      {pilotDef && (
        <div className="gf-card-pilot-strip">
          <span className="gf-pilot-dot" />
          <span>{pilotDef.commandPilotName ?? pilotDef.name}</span>
        </div>
      )}

      {keywords.length > 0 && size !== 'xs' && (
        <div className="gf-card-kw-row">
          {keywords.slice(0, 3).map(k => (
            <span key={k} className="gf-kw-pill">
              {k}
            </span>
          ))}
        </div>
      )}

      <div className="gf-card-bottom">
        {card?.type === 'COMMAND' && !card.commandPilotName ? (
          <span className="gf-cmd-timing">{card.timings.filter(t => t === 'Main' || t === 'Action').join('/')}</span>
        ) : card?.type === 'BASE' ? (
          <span className="gf-card-hp">HP {hpVal}</span>
        ) : (
          <>
            <span className="gf-card-ap">{isPilotLike && !unitStats ? `+${apVal}` : apVal}</span>
            <span className="gf-card-hp">{isPilotLike && !unitStats ? `+${hpVal}` : hpVal}</span>
          </>
        )}
      </div>
    </div>
  );
}
