import { useState } from 'react';
import { DECKS, expandDeck } from '../data/decks.ts';
import type { AiDifficulty } from '../engine/index.ts';
import { CardFace } from './CardFace.tsx';
import { ColorIcon } from './ColorIcon.tsx';
import type { CustomDeck } from './storage.ts';

interface DeckPickerProps {
  customDecks: CustomDeck[];
  hasActiveSave: boolean;
  onStartDuel: (opts: {
    playerDeckId: string;
    playerDeckName: string;
    playerCards: string[];
    oppDeckId: string;
    oppDeckName: string;
    oppCards: string[];
    difficulty: AiDifficulty;
  }) => void;
  onBack: () => void;
}

export function DeckPicker({ customDecks, hasActiveSave, onStartDuel, onBack }: DeckPickerProps) {
  const [playerDeckId, setPlayerDeckId] = useState(DECKS[0].id);
  const [oppDeckId, setOppDeckId] = useState(DECKS[2].id);
  const [difficulty, setDifficulty] = useState<AiDifficulty>('normal');
  const [confirmReplace, setConfirmReplace] = useState(false);

  const allPlayerOptions = [
    ...DECKS.map(d => ({
      id: d.id,
      name: d.name,
      tagline: d.tagline,
      colors: d.colors,
      featuredCardId: d.featuredCardId,
      cards: expandDeck(d.entries),
      isCustom: false,
    })),
    ...customDecks
      .filter(cd => Object.values(cd.cards).reduce((a, b) => a + b, 0) === 50)
      .map(cd => {
        const expanded: string[] = [];
        for (const [cid, qty] of Object.entries(cd.cards)) {
          for (let i = 0; i < qty; i++) expanded.push(cid);
        }
        return {
          id: cd.id,
          name: `${cd.name} (Custom)`,
          tagline: 'Custom 50-card build',
          colors: DECKS[0].colors,
          featuredCardId: expanded[0] ?? 'ST01-001',
          cards: expanded,
          isCustom: true,
        };
      }),
  ];

  const myDeck = allPlayerOptions.find(d => d.id === playerDeckId) ?? allPlayerOptions[0];
  const oppDeck = DECKS.find(d => d.id === oppDeckId) ?? DECKS[2];

  const surpriseMe = () => {
    const pIdx = Math.floor(Math.random() * DECKS.length);
    let oIdx = Math.floor(Math.random() * DECKS.length);
    if (oIdx === pIdx) oIdx = (pIdx + 1) % DECKS.length;
    setPlayerDeckId(DECKS[pIdx].id);
    setOppDeckId(DECKS[oIdx].id);
  };

  const launch = () => {
    if (hasActiveSave && !confirmReplace) {
      setConfirmReplace(true);
      return;
    }
    onStartDuel({
      playerDeckId: myDeck.id,
      playerDeckName: myDeck.name,
      playerCards: myDeck.cards,
      oppDeckId: oppDeck.id,
      oppDeckName: oppDeck.name,
      oppCards: expandDeck(oppDeck.entries),
      difficulty,
    });
  };

  return (
    <div className="gf-screen gf-picker-screen" data-testid="deck-picker">
      <div className="gf-page-header">
        <div>
          <span className="gf-kicker">QUICK DUEL BRIEFING</span>
          <h2>SELECT MOBILE SUIT DECKS</h2>
        </div>
        <div className="gf-header-btns">
          <button className="gf-btn-secondary" onClick={surpriseMe}>
            Surprise Me
          </button>
          <button className="gf-btn-secondary" onClick={onBack}>
            Back
          </button>
        </div>
      </div>

      <div className="gf-picker-bar">
        <div className="gf-diff-group">
          <span>AI DIFFICULTY:</span>
          {(['easy', 'normal', 'hard'] as AiDifficulty[]).map(d => (
            <button
              key={d}
              className={`gf-diff-btn ${difficulty === d ? 'is-active' : ''}`}
              onClick={() => setDifficulty(d)}
            >
              {d.toUpperCase()}
            </button>
          ))}
        </div>

        <button className="gf-btn-primary gf-launch-btn" data-testid="start-duel-btn" onClick={launch}>
          {confirmReplace ? 'Replace Saved Match & Sortie!' : `Sortie: ${myDeck.name} vs ${oppDeck.name}`}
        </button>
      </div>

      <div className="gf-picker-columns">
        <section className="gf-picker-col">
          <h3>YOUR DECK ({allPlayerOptions.length})</h3>
          <div className="gf-deck-list">
            {allPlayerOptions.map(d => (
              <div
                key={d.id}
                className={`gf-deck-row ${d.id === myDeck.id ? 'is-selected' : ''}`}
                onClick={() => setPlayerDeckId(d.id)}
              >
                <CardFace cardId={d.featuredCardId} size="xs" />
                <div className="gf-deck-row-info">
                  <div className="gf-deck-row-title">
                    <strong>{d.name}</strong>
                    <span className="gf-deck-colors">
                      {!d.isCustom && d.colors.map(c => <ColorIcon key={c} color={c} size={14} />)}
                    </span>
                  </div>
                  <div className="gf-deck-row-sub">{d.tagline}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="gf-picker-col">
          <h3>OPPONENT AI DECK ({DECKS.length})</h3>
          <div className="gf-deck-list">
            {DECKS.map(d => (
              <div
                key={d.id}
                className={`gf-deck-row ${d.id === oppDeck.id ? 'is-selected' : ''}`}
                onClick={() => setOppDeckId(d.id)}
              >
                <CardFace cardId={d.featuredCardId} size="xs" />
                <div className="gf-deck-row-info">
                  <div className="gf-deck-row-title">
                    <strong>{d.name}</strong>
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
        </section>
      </div>
    </div>
  );
}
