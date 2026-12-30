import { useEffect, useRef, useState } from 'react';
import type { Seat } from '../engine/index.ts';

interface CoinFlipModalProps {
  playerWonFlip: boolean;
  aiChosenFirstSeat: Seat;
  playerDeckName: string;
  oppDeckName: string;
  onChooseFirstSeat: (firstSeat: Seat) => void;
}

export function CoinFlipModal({
  playerWonFlip,
  aiChosenFirstSeat,
  playerDeckName,
  oppDeckName,
  onChooseFirstSeat,
}: CoinFlipModalProps) {
  const [landed, setLanded] = useState(false);
  const doneRef = useRef(false);

  const commit = (firstSeat: Seat) => {
    if (doneRef.current) return;
    doneRef.current = true;
    onChooseFirstSeat(firstSeat);
  };

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const landMs = reduced ? 100 : 1150;

    const t1 = window.setTimeout(() => setLanded(true), landMs);
    // Official Bandai GCG Q9: if YOU win the flip, never auto-pick — wait for your 1st/2nd choice!
    // If CPU won the flip, reveal CPU's choice then auto-advance into Mulligan cleanly.
    const t2 = !playerWonFlip
      ? window.setTimeout(() => commit(aiChosenFirstSeat), reduced ? 1500 : 2550)
      : null;

    const onKey = (e: KeyboardEvent) => {
      if (!playerWonFlip && (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape')) {
        e.preventDefault();
        commit(aiChosenFirstSeat);
      } else if (playerWonFlip && !landed && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        setLanded(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t1);
      if (t2 !== null) window.clearTimeout(t2);
      window.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerWonFlip, aiChosenFirstSeat]);

  const playerEndsUpFirst = aiChosenFirstSeat === 0;

  return (
    <div
      className="gf-modal-backdrop gf-coin-backdrop"
      data-testid="coin-flip-modal"
      onClick={() => {
        if (!landed) {
          setLanded(true);
          return;
        }
        if (!playerWonFlip) commit(aiChosenFirstSeat);
      }}
    >
      <div
        className={`gf-modal-panel gf-coin-panel ${landed ? 'is-landed' : 'is-flipping'} ${
          playerWonFlip ? 'is-first' : 'is-second'
        }`}
        role="dialog"
        aria-modal="true"
        aria-label="First Turn Coin Flip"
        onClick={e => {
          e.stopPropagation();
          if (!landed) setLanded(true);
        }}
      >
        <span className="gf-kicker">OFFICIAL GCG Q9 • TURN ORDER COIN FLIP</span>
        <h2 className="gf-modal-title gf-coin-title">
          {!landed
            ? 'FLIPPING FOR FIRST TURN...'
            : playerWonFlip
              ? 'YOU WON THE FLIP!'
              : 'OPPONENT WON THE FLIP!'}
        </h2>

        <div className="gf-coin-stage" aria-hidden="true">
          <div className={`gf-coin-ring ${landed ? 'is-burst' : ''}`} />
          <div
            className={`gf-coin-disc ${landed ? 'is-landed' : 'is-spinning'} ${
              playerWonFlip ? 'land-first' : 'land-second'
            }`}
          >
            <div className="gf-coin-face gf-coin-front">
              <span className="gf-coin-crest">V</span>
              <strong>YOU</strong>
              <span className="gf-coin-sub">CHOOSE</span>
            </div>
            <div className="gf-coin-face gf-coin-back">
              <span className="gf-coin-crest">★</span>
              <strong>CPU</strong>
              <span className="gf-coin-sub">PICKS</span>
            </div>
          </div>
        </div>

        <div className="gf-coin-matchup">
          <span className={landed && playerWonFlip ? 'is-winner' : ''}>YOU • {playerDeckName}</span>
          <span className="gf-coin-vs">VS</span>
          <span className={landed && !playerWonFlip ? 'is-winner' : ''}>CPU • {oppDeckName}</span>
        </div>

        {playerWonFlip ? (
          <div className={`gf-coin-choice-wrap ${landed ? 'is-visible' : ''}`}>
            <p className="gf-coin-choice-prompt">
              Choose who goes first <strong>before</strong> looking at your starting hand:
            </p>
            <div className="gf-coin-choice-grid">
              <button
                type="button"
                className="gf-coin-choice-btn is-first"
                data-testid="coin-choose-first"
                onClick={() => commit(0)}
              >
                <span className="gf-coin-choice-badge">TURN 1</span>
                <strong>Go First</strong>
                <span>Play first — place 1 Resource &amp; draw 1 card on Turn 1.</span>
              </button>
              <button
                type="button"
                className="gf-coin-choice-btn is-second"
                data-testid="coin-choose-second"
                onClick={() => commit(1)}
              >
                <span className="gf-coin-choice-badge">+1 EX RESOURCE</span>
                <strong>Go Second</strong>
                <span>Opponent acts first; you start with +1 bonus EX Resource!</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            <div
              className={`gf-coin-result-banner ${landed ? 'is-visible' : ''} ${
                playerEndsUpFirst ? 'is-first' : 'is-second'
              }`}
              data-testid="coin-flip-result"
            >
              {playerEndsUpFirst ? (
                <>
                  <strong>OPPONENT CHOSE 2ND (+1 EX) — YOU GO FIRST!</strong>
                  <span>You take Turn 1 (place 1 Resource &amp; draw 1 card first).</span>
                </>
              ) : (
                <>
                  <strong>OPPONENT CHOSE 1ST — YOU GO SECOND (+1 EX)</strong>
                  <span>Opponent takes Turn 1. You start with +1 bonus EX Resource!</span>
                </>
              )}
            </div>
            <div className="gf-modal-actions">
              <button
                type="button"
                className="gf-btn-primary"
                data-testid="coin-flip-continue"
                onClick={() => commit(aiChosenFirstSeat)}
              >
                {landed ? 'Proceed to Mulligan' : 'Skip Flip → Mulligan'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
