import { useEffect, useRef, useState } from 'react';

interface CoinFlipModalProps {
  playerGoesFirst: boolean;
  playerDeckName: string;
  oppDeckName: string;
  onComplete: () => void;
}

export function CoinFlipModal({
  playerGoesFirst,
  playerDeckName,
  oppDeckName,
  onComplete,
}: CoinFlipModalProps) {
  const [landed, setLanded] = useState(false);
  const doneRef = useRef(false);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onComplete();
  };

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const landMs = reduced ? 120 : 1200;
    const autoDoneMs = reduced ? 1600 : 2550;

    const t1 = window.setTimeout(() => setLanded(true), landMs);
    const t2 = window.setTimeout(finish, autoDoneMs);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className="gf-modal-backdrop gf-coin-backdrop"
      data-testid="coin-flip-modal"
      onClick={finish}
    >
      <div
        className={`gf-modal-panel gf-coin-panel ${landed ? 'is-landed' : 'is-flipping'} ${
          playerGoesFirst ? 'is-first' : 'is-second'
        }`}
        role="dialog"
        aria-modal="true"
        aria-label="First Turn Coin Flip"
        onClick={e => {
          e.stopPropagation();
          if (landed) finish();
        }}
      >
        <span className="gf-kicker">TURN ORDER DETERMINATION</span>
        <h2 className="gf-modal-title gf-coin-title">
          {!landed
            ? 'FLIPPING FOR FIRST TURN...'
            : playerGoesFirst
              ? 'YOU GO FIRST!'
              : 'YOU GO SECOND!'}
        </h2>

        <div className="gf-coin-stage" aria-hidden="true">
          <div className={`gf-coin-ring ${landed ? 'is-burst' : ''}`} />
          <div
            className={`gf-coin-disc ${landed ? 'is-landed' : 'is-spinning'} ${
              playerGoesFirst ? 'land-first' : 'land-second'
            }`}
          >
            <div className="gf-coin-face gf-coin-front">
              <span className="gf-coin-crest">V</span>
              <strong>1ST</strong>
              <span className="gf-coin-sub">YOU</span>
            </div>
            <div className="gf-coin-face gf-coin-back">
              <span className="gf-coin-crest">★</span>
              <strong>2ND</strong>
              <span className="gf-coin-sub">+1 EX</span>
            </div>
          </div>
        </div>

        <div className="gf-coin-matchup">
          <span className={landed && playerGoesFirst ? 'is-winner' : ''}>YOU • {playerDeckName}</span>
          <span className="gf-coin-vs">VS</span>
          <span className={landed && !playerGoesFirst ? 'is-winner' : ''}>CPU • {oppDeckName}</span>
        </div>

        <div
          className={`gf-coin-result-banner ${landed ? 'is-visible' : ''} ${
            playerGoesFirst ? 'is-first' : 'is-second'
          }`}
          data-testid="coin-flip-result"
        >
          {playerGoesFirst ? (
            <>
              <strong>YOU GO FIRST (TURN 1)</strong>
              <span>You place 1 Resource and draw 1 card first.</span>
            </>
          ) : (
            <>
              <strong>OPPONENT GOES FIRST — YOU GO SECOND</strong>
              <span>You start with +1 bonus EX Resource on your first turn!</span>
            </>
          )}
        </div>

        <div className="gf-modal-actions">
          <button
            type="button"
            className="gf-btn-primary"
            data-testid="coin-flip-continue"
            onClick={finish}
          >
            {landed ? 'Proceed to Mulligan' : 'Skip Flip → Mulligan'}
          </button>
        </div>
      </div>
    </div>
  );
}
