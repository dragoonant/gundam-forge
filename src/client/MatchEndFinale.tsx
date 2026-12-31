import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundDirector } from '../audio/audio.ts';
import { CARDS } from '../data/cards.ts';
import { getCardOrTokenMeta, getEffectiveStats, type GameState, type Seat } from '../engine/index.ts';
import { getCardArtUrl } from './artManifest.ts';
import { getAttackVideoUrl } from './attackVideos.ts';

export type FinalePhase = 'climax' | 'summary' | 'inspecting';

export interface MatchSummary {
  didWin: boolean;
  winnerSeat: Seat;
  winKind: 'direct-hit' | 'deck-out' | 'effect';
  finishingCardId: string | null;
  finishingName: string;
  finishingPilotId: string | null;
  finishingPilotName: string | null;
  finishingLinked: boolean;
  videoUrl: string | null;
  artUrl: string | null;
  stats: {
    turns: number;
    unitsDestroyed: number;
    shieldsBroken: number;
    damageDealt: number;
    yourShields: number;
    enemyShields: number;
  };
}

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function computeMatchSummary(state: GameState, humanSeat: Seat): MatchSummary {
  const winnerSeat: Seat = state.winner ?? humanSeat;
  const loserSeat: Seat = winnerSeat === 0 ? 1 : 0;
  const oppSeat: Seat = humanSeat === 0 ? 1 : 0;
  const didWin = winnerSeat === humanSeat;
  const reason = state.winReason ?? '';

  const isDeckOut = /deck|empty|out of cards|drawn out/i.test(reason);

  // Locate the winning player's finishing card (last attack or decisive effect)
  let finishingCardId: string | null = null;
  let finishingUnitUid: string | null = null;
  let sawFinalAttack = false;

  for (let i = state.log.length - 1; i >= 0; i--) {
    const ev = state.log[i];
    if (ev.seat !== winnerSeat) continue;
    if (!isDeckOut && ev.type === 'ATTACK_DECLARE' && ev.cardId) {
      finishingCardId = ev.cardId;
      finishingUnitUid = ev.unitUid ?? null;
      sawFinalAttack = ev.turn >= state.turn - 1;
      break;
    }
    if (
      !finishingCardId &&
      (ev.type === 'COMMAND_PLAY' || ev.type === 'ABILITY_ACTIVATE' || ev.type === 'UNIT_DEPLOY') &&
      (ev.cardId || ev.sourceCardId)
    ) {
      finishingCardId = ev.cardId ?? ev.sourceCardId ?? null;
      finishingUnitUid = ev.unitUid ?? null;
    }
  }

  // Fallback to strongest surviving unit on winner's board, or highest-level unit in winner's deck/trash
  const winnerPlayer = state.players[winnerSeat];
  if (!finishingCardId && winnerPlayer.units.length > 0) {
    const best = [...winnerPlayer.units].sort((a, b) => {
      const sa = getEffectiveStats(state, winnerSeat, a);
      const sb = getEffectiveStats(state, winnerSeat, b);
      return sb.ap + sb.maxHp - (sa.ap + sa.maxHp);
    })[0];
    finishingCardId = best.cardId;
    finishingUnitUid = best.uid;
  }
  if (!finishingCardId) {
    const pool = [...winnerPlayer.trash, ...winnerPlayer.hand, ...winnerPlayer.deck];
    const bestCard = pool
      .map(c => CARDS[c.cardId])
      .filter(Boolean)
      .sort((a, b) => (b.type === 'UNIT' ? 10 : 0) + b.level - ((a.type === 'UNIT' ? 10 : 0) + a.level))[0];
    if (bestCard) finishingCardId = bestCard.id;
  }

  // Resolve paired pilot / Link status if the finishing unit is still on board
  const boardUnit =
    (finishingUnitUid ? winnerPlayer.units.find(u => u.uid === finishingUnitUid) : null) ??
    (finishingCardId ? winnerPlayer.units.find(u => u.cardId === finishingCardId) : null) ??
    null;

  const finishingPilotId = boardUnit?.pilot?.cardId ?? null;
  const finishingPilotName = finishingPilotId ? CARDS[finishingPilotId]?.name ?? null : null;
  const finishingLinked = boardUnit ? getEffectiveStats(state, winnerSeat, boardUnit).isLinked : false;
  const finishingName = finishingCardId ? getCardOrTokenMeta(finishingCardId).name : winnerPlayer.deckName;

  // Find animated cut-in video (preferring finishing unit, then any unit on winner's board, then winner's deck/trash)
  let videoUrl = finishingCardId ? getAttackVideoUrl(finishingCardId) : null;
  if (!videoUrl) {
    for (const u of winnerPlayer.units) {
      const url = getAttackVideoUrl(u.cardId);
      if (url) {
        videoUrl = url;
        break;
      }
    }
  }
  if (!videoUrl) {
    const pool = [...winnerPlayer.trash, ...winnerPlayer.hand, ...winnerPlayer.deck];
    for (const c of pool) {
      const url = getAttackVideoUrl(c.cardId);
      if (url) {
        videoUrl = url;
        break;
      }
    }
  }

  const artUrl = finishingCardId ? getCardArtUrl(finishingCardId) : null;
  const winKind: MatchSummary['winKind'] = isDeckOut ? 'deck-out' : sawFinalAttack ? 'direct-hit' : 'effect';

  // Combat telemetry from match log (from the human player's perspective)
  let unitsDestroyed = 0;
  let shieldsBroken = 0;
  let damageDealt = 0;
  for (const ev of state.log) {
    if (ev.type === 'UNIT_DESTROY' && ev.seat === oppSeat) {
      unitsDestroyed += 1;
    } else if (ev.type === 'SHIELD_BREAK' && ev.seat === oppSeat) {
      shieldsBroken += 1;
    } else if (
      (ev.type === 'DAMAGE_UNIT' || ev.type === 'DAMAGE_BASE' || ev.type === 'BREACH_DAMAGE') &&
      (ev.targetSeat === oppSeat || (ev.targetSeat === undefined && ev.seat === humanSeat))
    ) {
      damageDealt += ev.amount ?? 0;
    }
  }

  // Ensure loser seat reference is used cleanly
  void loserSeat;

  return {
    didWin,
    winnerSeat,
    winKind,
    finishingCardId,
    finishingName,
    finishingPilotId,
    finishingPilotName,
    finishingLinked,
    videoUrl,
    artUrl,
    stats: {
      turns: state.turn,
      unitsDestroyed,
      shieldsBroken,
      damageDealt,
      yourShields: state.players[humanSeat].shields.length,
      enemyShields: state.players[oppSeat].shields.length,
    },
  };
}

interface MatchEndFinaleProps {
  state: GameState;
  humanSeat: Seat;
  speed: 'full' | 'quick' | 'instant';
  mode: 'duel' | 'cup';
  onRematch: () => void;
  onCupContinue?: () => void;
  onCopyReplay: () => void;
  onExitToMenu: () => void;
  onFinalePhaseChange?: (phase: FinalePhase, didWin: boolean) => void;
}

export function MatchEndFinale({
  state,
  humanSeat,
  speed,
  mode,
  onRematch,
  onCupContinue,
  onCopyReplay,
  onExitToMenu,
  onFinalePhaseChange,
}: MatchEndFinaleProps) {
  const summary = useMemo(() => computeMatchSummary(state, humanSeat), [state, humanSeat]);
  const skipClimax = speed === 'instant' || prefersReducedMotion();
  const [phase, setPhase] = useState<FinalePhase>(() => (skipClimax ? 'summary' : 'climax'));
  const [videoBroken, setVideoBroken] = useState(false);
  const stingerPlayedRef = useRef(false);

  const finishClimax = useCallback(() => {
    setPhase(cur => (cur === 'climax' ? 'summary' : cur));
  }, []);

  // Notify parent arena so it can apply board shake / dissolve / desaturation classes
  useEffect(() => {
    onFinalePhaseChange?.(phase, summary.didWin);
  }, [phase, summary.didWin, onFinalePhaseChange]);

  // Play layered impact audio stinger once when climax begins
  useEffect(() => {
    if (phase !== 'climax' || stingerPlayedRef.current || speed === 'instant') return;
    stingerPlayedRef.current = true;
    const stingerKind =
      summary.winKind === 'deck-out'
        ? 'deck-out'
        : summary.didWin
          ? 'impact-win'
          : 'impact-loss';
    soundDirector.playFinaleStinger(stingerKind);
  }, [phase, speed, summary.didWin, summary.winKind]);

  // Auto-transition from climax to summary modal
  useEffect(() => {
    if (phase !== 'climax') return;
    const durationMs = speed === 'quick' ? 1550 : 2500;
    const timer = window.setTimeout(finishClimax, durationMs);
    return () => window.clearTimeout(timer);
  }, [phase, speed, finishClimax]);

  // Keyboard skip during climax (Space / Enter / Escape)
  useEffect(() => {
    if (phase !== 'climax') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        finishClimax();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, finishClimax]);

  const showVideo = Boolean(summary.videoUrl && !videoBroken);
  const climaxKicker =
    summary.winKind === 'deck-out'
      ? summary.didWin
        ? 'ENEMY SUPPLY DEPLETED'
        : 'DECK DEPLETED'
      : summary.didWin
        ? summary.winKind === 'direct-hit'
          ? 'DIRECT HIT'
          : 'DECISIVE STRIKE'
        : 'MAIN CAMERA DESTROYED';

  const climaxHeadline =
    summary.winKind === 'deck-out'
      ? summary.didWin
        ? 'DECK OUT VICTORY!'
        : 'SIGNAL LOST'
      : summary.didWin
        ? 'FINISHING BLOW!'
        : 'SIGNAL LOST';

  // PHASE 1: LETHAL BLOW CLIMAX OVERLAY (click anywhere / Space to skip straight to Summary)
  if (phase === 'climax') {
    return (
      <div
        className={`gf-finale-climax ${summary.didWin ? 'is-win' : 'is-loss'} is-${summary.winKind}`}
        data-testid="match-end-climax"
        role="presentation"
        onClick={finishClimax}
      >
        {/* Full-bleed Ace Cut-In Video on Victory */}
        {summary.didWin && showVideo && (
          <div className="gf-finale-bg-video-wrap" aria-hidden="true">
            <video
              className="gf-finale-bg-video"
              src={summary.videoUrl!}
              autoPlay
              muted
              playsInline
              loop
              onError={() => setVideoBroken(true)}
            />
            <div className="gf-finale-speedlines" />
          </div>
        )}

        {/* Anime Hitstop Impact Flash */}
        <div className="gf-finale-flash" aria-hidden="true" />

        {/* Victory: Chain-reaction detonation bursts over defeated enemy side */}
        {summary.didWin ? (
          <div className="gf-finale-detonations" aria-hidden="true">
            <div className="gf-finale-burst b1" />
            <div className="gf-finale-burst b2" />
            <div className="gf-finale-burst b3" />
            <div className="gf-finale-shockwave" />
          </div>
        ) : (
          /* Defeat: Shattered Gundam Cockpit Visor SVG + CRT Glitch Scanlines */
          <>
            <svg
              className="gf-visor-crack-svg"
              viewBox="0 0 1200 720"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <g className="gf-visor-crack-lines" fill="none" strokeLinecap="round">
                <path d="M 600 350 L 340 160 L 110 40" stroke="rgba(255,255,255,0.78)" strokeWidth="2.8" />
                <path d="M 600 350 L 840 175 L 1140 55" stroke="rgba(255,255,255,0.72)" strokeWidth="2.5" />
                <path d="M 600 350 L 950 385 L 1200 470" stroke="rgba(255,255,255,0.68)" strokeWidth="2.4" />
                <path d="M 600 350 L 790 545 L 980 720" stroke="rgba(255,255,255,0.62)" strokeWidth="2.2" />
                <path d="M 600 350 L 390 540 L 180 710" stroke="rgba(255,255,255,0.68)" strokeWidth="2.4" />
                <path d="M 600 350 L 245 365 L 0 420" stroke="rgba(255,255,255,0.65)" strokeWidth="2.2" />
                <path d="M 340 160 L 470 70 M 840 175 L 770 40 M 390 540 L 530 670 M 950 385 L 1060 270" stroke="rgba(251,113,133,0.58)" strokeWidth="1.6" />
                <polygon
                  points="540,300 655,290 695,365 620,425 520,395"
                  stroke="rgba(255,255,255,0.55)"
                  strokeWidth="1.8"
                  fill="rgba(251,113,133,0.08)"
                />
                <polygon
                  points="455,245 735,235 815,375 685,485 450,455 395,345"
                  stroke="rgba(255,255,255,0.34)"
                  strokeWidth="1.3"
                />
              </g>
            </svg>
            <div className="gf-finale-crt-glitch" aria-hidden="true" />
          </>
        )}

        {/* Kinetic Center Slash Callout */}
        <div className="gf-finale-slash-banner">
          <span className="gf-finale-kicker">{climaxKicker}</span>
          <h2 className="gf-finale-headline">{climaxHeadline}</h2>
          <div className="gf-finale-unit-tag">
            <span>{summary.finishingName}</span>
            {summary.finishingPilotName && (
              <span className="gf-finale-pilot-sub">
                + {summary.finishingPilotName}
                {summary.finishingLinked ? ' • LINKED' : ''}
              </span>
            )}
          </div>
        </div>

        <div className="gf-finale-skip-hint">CLICK OR PRESS SPACE TO SKIP</div>
      </div>
    );
  }

  // PHASE 3: INSPECTING FINAL BOARD (floating non-blocking top bar)
  if (phase === 'inspecting') {
    return (
      <div
        className={`gf-finale-inspect-bar ${summary.didWin ? 'is-win' : 'is-loss'}`}
        data-testid="match-end-inspect-bar"
      >
        <span className="gf-finale-inspect-badge">
          {summary.didWin ? 'VICTORY' : 'DEFEAT'} • FINAL BOARD
        </span>
        <button
          className="gf-btn-primary gf-btn-sm"
          data-testid="reopen-match-end-btn"
          onClick={() => setPhase('summary')}
        >
          {summary.didWin ? 'Show Victory Screen' : 'Show Defeat Screen'}
        </button>
        {mode === 'cup' && onCupContinue ? (
          <button className="gf-btn-secondary gf-btn-sm" onClick={onCupContinue}>
            Continue Cup
          </button>
        ) : (
          <button className="gf-btn-secondary gf-btn-sm" onClick={onRematch}>
            Rematch
          </button>
        )}
        <button className="gf-btn-secondary gf-btn-sm" onClick={onExitToMenu}>
          Title
        </button>
      </div>
    );
  }

  // PHASE 2: UPGRADED GUNDAM COCKPIT FINALE MODAL
  return (
    <div className={`gf-modal-backdrop gf-finale-backdrop ${summary.didWin ? 'is-win' : 'is-loss'}`}>
      <div
        className={`gf-modal-panel gf-victory-panel ${summary.didWin ? 'is-win' : 'is-loss'}`}
        data-testid="match-end-modal"
      >
        <div className="gf-victory-sweep" aria-hidden="true" />
        <div className={`gf-victory-badge ${summary.didWin ? 'is-win' : 'is-loss'}`}>
          {summary.didWin ? 'MISSION COMPLETE' : 'SIGNAL LOST'}
        </div>
        <h2 className={`gf-victory-title ${summary.didWin ? 'is-win' : 'is-loss'}`}>
          {summary.didWin ? 'VICTORY!' : 'DEFEAT'}
        </h2>
        <p className="gf-modal-sub gf-victory-reason">{state.winReason}</p>

        {/* Ace / Finisher Showcase */}
        <div className={`gf-victory-showcase ${summary.didWin ? 'is-win' : 'is-loss'}`} data-testid="match-end-showcase">
          <div className="gf-victory-media">
            {summary.didWin && showVideo ? (
              <video
                className="gf-victory-video"
                data-testid="match-end-ace-video"
                src={summary.videoUrl!}
                autoPlay
                muted
                loop
                playsInline
                onError={() => setVideoBroken(true)}
              />
            ) : summary.artUrl ? (
              <img className="gf-victory-art" src={summary.artUrl} alt={summary.finishingName} draggable={false} />
            ) : null}
            <div className="gf-victory-media-scrim" aria-hidden="true" />
          </div>
          <div className="gf-victory-showcase-meta">
            <span className="gf-victory-showcase-kicker">
              {summary.didWin
                ? summary.winKind === 'deck-out'
                  ? 'COMMANDING ACE'
                  : 'FINISHING BLOW'
                : 'DEFEATED BY'}
            </span>
            <strong className="gf-victory-showcase-name">{summary.finishingName}</strong>
            {summary.finishingPilotName && (
              <span className="gf-victory-showcase-pilot">
                Pilot: {summary.finishingPilotName}
                {summary.finishingLinked && <em className="gf-victory-link-pill">LINKED</em>}
              </span>
            )}
          </div>
        </div>

        {/* Rich Match Telemetry Grid */}
        <div className="gf-victory-stats-grid" data-testid="match-end-stats">
          <div className="gf-victory-stat-tile">
            <span className="gf-victory-stat-label">TURNS</span>
            <strong className="gf-victory-stat-val">{summary.stats.turns}</strong>
          </div>
          <div className="gf-victory-stat-tile">
            <span className="gf-victory-stat-label">UNITS DESTROYED</span>
            <strong className="gf-victory-stat-val">{summary.stats.unitsDestroyed}</strong>
          </div>
          <div className="gf-victory-stat-tile">
            <span className="gf-victory-stat-label">DAMAGE DEALT</span>
            <strong className="gf-victory-stat-val">{summary.stats.damageDealt}</strong>
          </div>
          <div className="gf-victory-stat-tile">
            <span className="gf-victory-stat-label">SHIELDS LEFT</span>
            <strong className="gf-victory-stat-val">
              {summary.stats.yourShields} <small>vs</small> {summary.stats.enemyShields}
            </strong>
          </div>
        </div>

        <div className="gf-modal-actions gf-victory-actions">
          {mode === 'cup' && onCupContinue ? (
            <button className="gf-btn-primary" onClick={onCupContinue}>
              Continue Orbital Cup
            </button>
          ) : (
            <button className="gf-btn-primary" onClick={onRematch}>
              Rematch
            </button>
          )}
          <button
            className="gf-btn-secondary"
            data-testid="view-final-board-btn"
            onClick={() => setPhase('inspecting')}
          >
            View Final Board
          </button>
          <button className="gf-btn-secondary" onClick={onCopyReplay}>
            Copy Replay Trace
          </button>
          <button className="gf-btn-secondary" onClick={onExitToMenu}>
            Return to Title
          </button>
        </div>
      </div>
    </div>
  );
}
