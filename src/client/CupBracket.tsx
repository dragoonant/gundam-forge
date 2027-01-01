import { useState } from 'react';
import { DECKS } from '../data/decks.ts';
import type { CupState } from '../engine/index.ts';
import { CardFace } from './CardFace.tsx';
import { ColorIcon } from './ColorIcon.tsx';

interface CupBracketProps {
  cup: CupState | null;
  onStartNewCup: (deckId: string) => void;
  onLaunchRound: () => void;
  onAbandonCup: () => void;
  onBack: () => void;
}

export function CupBracket({ cup, onStartNewCup, onLaunchRound, onAbandonCup, onBack }: CupBracketProps) {
  const [selectedDeckId, setSelectedDeckId] = useState(DECKS[0].id);

  return (
    <div className="gf-screen gf-cup-screen" data-testid="cup-bracket">
      <div className="gf-page-header">
        <div>
          <span className="gf-kicker">3-ROUND TOURNAMENT CIRCUIT</span>
          <h2>ORBITAL CUP BRACKET</h2>
        </div>
        <button className="gf-btn-secondary" onClick={onBack}>
          Back
        </button>
      </div>

      {!cup ? (
        <div className="gf-cup-setup">
          <p className="gf-modal-sub">
            Choose your deck to enter the 3-round Orbital Cup. Defeat 3 rival decks across Easy, Normal, and Hard AI to claim the championship!
          </p>
          <div className="gf-cup-deck-grid">
            {DECKS.map(d => (
              <div
                key={d.id}
                className={`gf-deck-row ${d.id === selectedDeckId ? 'is-selected' : ''}`}
                onClick={() => setSelectedDeckId(d.id)}
              >
                <CardFace cardId={d.featuredCardId} size="xs" />
                <div className="gf-deck-row-info">
                  <div className="gf-deck-row-title">
                    <strong>{d.name}</strong>
                    {d.category === 'GD07 Preview / Theorycraft' && (
                      <span className="gf-gd07-badge">GD07 Preview</span>
                    )}
                    <span className="gf-deck-colors">
                      {d.colors.map(c => (
                        <ColorIcon key={c} color={c} size={14} />
                      ))}
                    </span>
                  </div>
                  <div className="gf-deck-row-sub">{d.tagline}</div>
                </div>
              </div>
            ))}
          </div>
          <button
            className="gf-btn-primary gf-launch-btn"
            data-testid="enter-cup-btn"
            onClick={() => onStartNewCup(selectedDeckId)}
          >
            Enter Orbital Cup with {DECKS.find(d => d.id === selectedDeckId)?.name}
          </button>
        </div>
      ) : (
        <div className="gf-cup-active">
          <div className="gf-cup-banner">
            <div>
              <span className="gf-kicker">YOUR ENTRY</span>
              <h3>{cup.playerDeckName}</h3>
            </div>
            {cup.champion ? (
              <span className="gf-cup-trophy">ORBITAL CUP CHAMPION!</span>
            ) : cup.eliminated ? (
              <span className="gf-cup-elim">ELIMINATED — RETRY ANYTIME</span>
            ) : (
              <button className="gf-btn-primary" data-testid="launch-cup-round-btn" onClick={onLaunchRound}>
                Launch {cup.rounds[cup.currentRound].title}
              </button>
            )}
          </div>

          <div className="gf-bracket-rounds">
            {cup.rounds.map(r => {
              const oppDeck = DECKS.find(d => d.id === r.opponentDeckId) ?? DECKS[0];
              return (
                <div key={r.roundIndex} className={`gf-round-card is-${r.status}`}>
                  <div className="gf-round-head">
                    <span>{r.title}</span>
                    <span className="gf-round-diff">{r.difficulty.toUpperCase()} AI</span>
                  </div>
                  <div className="gf-round-body">
                    <CardFace cardId={oppDeck.featuredCardId} size="sm" />
                    <div>
                      <strong>{r.opponentName}</strong>
                      <div className="gf-round-status">Status: {r.status.toUpperCase()}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="gf-modal-actions">
            <button className="gf-btn-secondary" onClick={onAbandonCup}>
              {cup.champion || cup.eliminated ? 'Start New Orbital Cup' : 'Abandon Cup'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
