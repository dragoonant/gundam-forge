import { useMemo, useState } from 'react';
import { CARDS, CARD_LIST, type CardColor, type CardType } from '../data/cards.ts';
import { DECKS } from '../data/decks.ts';
import { CardFace } from './CardFace.tsx';
import { ColorIcon } from './ColorIcon.tsx';
import type { CustomDeck } from './storage.ts';

interface DeckBuilderProps {
  customDecks: CustomDeck[];
  onSaveDecks: (decks: CustomDeck[]) => void;
  onBack: () => void;
}

const COLORS: CardColor[] = ['Blue', 'Green', 'Red', 'White', 'Purple'];
const TYPES: CardType[] = ['UNIT', 'PILOT', 'COMMAND', 'BASE'];

export function DeckBuilder({ customDecks, onSaveDecks, onBack }: DeckBuilderProps) {
  const [deckName, setDeckName] = useState('Custom Strike Force');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    for (const e of DECKS[0].entries) initial[e.cardId] = e.qty;
    return initial;
  });
  const [colorFilter, setColorFilter] = useState<CardColor | 'ALL'>('ALL');
  const [typeFilter, setTypeFilter] = useState<CardType | 'ALL'>('ALL');
  const [setFilter, setSetFilter] = useState<'ALL' | 'GD07'>('ALL');
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const totalCards = useMemo(() => Object.values(counts).reduce((a, b) => a + b, 0), [counts]);
  const usedColors = useMemo(() => {
    const s = new Set<CardColor>();
    for (const [id, n] of Object.entries(counts)) {
      if (n > 0 && CARDS[id]) s.add(CARDS[id].color);
    }
    return [...s];
  }, [counts]);

  const filteredPool = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CARD_LIST.filter(c => {
      if (setFilter === 'GD07' && c.setCode !== 'GD07') return false;
      if (colorFilter !== 'ALL' && c.color !== colorFilter) return false;
      if (typeFilter !== 'ALL' && c.type !== typeFilter) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.id.toLowerCase().includes(q) && !c.traits.join(' ').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [colorFilter, typeFilter, setFilter, search]);

  const addCard = (id: string) => {
    const def = CARDS[id];
    const cur = counts[id] ?? 0;
    if (cur >= 4) {
      setNotice('Maximum 4 copies per card number (Q3).');
      return;
    }
    if (totalCards >= 50) {
      setNotice('Main Deck is already at 50 cards.');
      return;
    }
    if (!usedColors.includes(def.color) && usedColors.length >= 2) {
      setNotice(`Deck already uses 2 colors (${usedColors.join(' / ')}). Official rules allow up to 2 colors (Q2).`);
      return;
    }
    setNotice(null);
    setCounts(prev => ({ ...prev, [id]: cur + 1 }));
  };

  const removeCard = (id: string) => {
    setCounts(prev => {
      const cur = prev[id] ?? 0;
      if (cur <= 1) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: cur - 1 };
    });
  };

  const loadTemplate = (deckId: string) => {
    const d = DECKS.find(x => x.id === deckId);
    if (!d) return;
    const next: Record<string, number> = {};
    for (const e of d.entries) next[e.cardId] = e.qty;
    setCounts(next);
    setDeckName(`${d.name} Remix`);
    setEditingId(null);
    setNotice(`Loaded ${d.name} as template.`);
  };

  const saveCurrentDeck = () => {
    if (totalCards !== 50) {
      setNotice(`Deck must contain exactly 50 cards (currently ${totalCards}).`);
      return;
    }
    if (usedColors.length > 2 || usedColors.length === 0) {
      setNotice('Deck must contain 1 or 2 colors.');
      return;
    }
    const id = editingId ?? `custom-${Date.now()}`;
    const nextDeck: CustomDeck = {
      id,
      name: deckName.trim() || 'Custom Deck',
      cards: counts,
      updatedAt: new Date().toISOString(),
    };
    const nextList = editingId ? customDecks.map(d => (d.id === editingId ? nextDeck : d)) : [...customDecks, nextDeck];
    onSaveDecks(nextList);
    setEditingId(id);
    setNotice(`Saved "${nextDeck.name}"! Available now in Quick Duel & Orbital Cup.`);
  };

  const deckEntries = Object.entries(counts)
    .filter(([, n]) => n > 0)
    .sort((a, b) => (CARDS[a[0]]?.level ?? 0) - (CARDS[b[0]]?.level ?? 0) || a[0].localeCompare(b[0]));

  return (
    <div className="gf-screen gf-builder-screen" data-testid="deck-builder">
      <div className="gf-page-header">
        <div>
          <span className="gf-kicker">HANGAR DECK BAY • {Object.keys(CARDS).length} AUTHORED CARDS</span>
          <h2>DECK BUILDER</h2>
        </div>
        <div className="gf-header-btns">
          <select
            className="gf-input"
            defaultValue=""
            onChange={e => {
              if (e.target.value) loadTemplate(e.target.value);
            }}
          >
            <option value="">Load Meta Template...</option>
            <optgroup label="GD07 Preview / Theorycraft">
              {DECKS.filter(d => d.category === 'GD07 Preview / Theorycraft').map(d => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="Standard Meta (ST01–GD06)">
              {DECKS.filter(d => d.category !== 'GD07 Preview / Theorycraft').map(d => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </optgroup>
          </select>
          <button
            type="button"
            className={`gf-btn-secondary ${setFilter === 'GD07' ? 'is-active' : ''}`}
            onClick={() => setSetFilter(s => (s === 'GD07' ? 'ALL' : 'GD07'))}
          >
            {setFilter === 'GD07' ? 'Showing: GD07 Blazing Fist' : 'Filter: GD07 Only'}
          </button>
          <button className="gf-btn-secondary" onClick={onBack}>
            Back
          </button>
        </div>
      </div>

      {notice && <div className="gf-builder-notice">{notice}</div>}

      <div className="gf-builder-layout">
        {/* Left: Filterable Visual Card Catalog */}
        <section className="gf-builder-catalog">
          <div className="gf-filter-bar">
            <input
              className="gf-input"
              type="text"
              placeholder="Search name, ID, or trait..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            <div className="gf-filter-pills">
              <button
                className={`gf-pill-btn ${colorFilter === 'ALL' ? 'is-active' : ''}`}
                onClick={() => setColorFilter('ALL')}
              >
                ALL
              </button>
              {COLORS.map(c => (
                <button
                  key={c}
                  className={`gf-pill-btn ${colorFilter === c ? 'is-active' : ''}`}
                  onClick={() => setColorFilter(c)}
                >
                  <ColorIcon color={c} size={13} /> {c}
                </button>
              ))}
            </div>
            <div className="gf-filter-pills">
              <button
                className={`gf-pill-btn ${typeFilter === 'ALL' ? 'is-active' : ''}`}
                onClick={() => setTypeFilter('ALL')}
              >
                ALL TYPES
              </button>
              {TYPES.map(t => (
                <button
                  key={t}
                  className={`gf-pill-btn ${typeFilter === t ? 'is-active' : ''}`}
                  onClick={() => setTypeFilter(t)}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="gf-catalog-grid">
            {filteredPool.map(c => {
              const qty = counts[c.id] ?? 0;
              return (
                <div key={c.id} className="gf-catalog-cell" onClick={() => addCard(c.id)}>
                  <CardFace cardId={c.id} size="sm" countBadge={qty > 0 ? qty : undefined} />
                  <div className="gf-catalog-qty">{qty}/4</div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Current 50-Card Deck List */}
        <aside className="gf-builder-sidebar">
          <input
            className="gf-input gf-deck-name-input"
            type="text"
            value={deckName}
            onChange={e => setDeckName(e.target.value)}
          />
          <div className="gf-deck-meter">
            <strong className={totalCards === 50 ? 'is-valid' : 'is-invalid'}>{totalCards} / 50 CARDS</strong>
            <span className="gf-deck-colors">
              {usedColors.map(c => (
                <ColorIcon key={c} color={c} size={15} />
              ))}
              ({usedColors.length}/2 colors)
            </span>
          </div>
          <div className="gf-builder-actions">
            <button className="gf-btn-primary" disabled={totalCards !== 50} onClick={saveCurrentDeck}>
              Save Deck
            </button>
            <button className="gf-btn-secondary" onClick={() => setCounts({})}>
              Clear
            </button>
          </div>

          <div className="gf-deck-entries">
            {deckEntries.map(([id, qty]) => {
              const def = CARDS[id];
              return (
                <div key={id} className="gf-entry-row">
                  <ColorIcon color={def.color} size={14} />
                  <span className="gf-entry-lv">Lv{def.level}</span>
                  <span className="gf-entry-name">{def.name}</span>
                  <button className="gf-qty-btn" onClick={() => removeCard(id)}>
                    −
                  </button>
                  <span className="gf-entry-qty">{qty}</span>
                  <button className="gf-qty-btn" onClick={() => addCard(id)}>
                    +
                  </button>
                </div>
              );
            })}
          </div>

          {customDecks.length > 0 && (
            <div className="gf-saved-decks">
              <h4>SAVED CUSTOM DECKS</h4>
              {customDecks.map(cd => (
                <div key={cd.id} className="gf-saved-deck-item">
                  <button
                    className="gf-link-btn"
                    onClick={() => {
                      setEditingId(cd.id);
                      setDeckName(cd.name);
                      setCounts(cd.cards);
                    }}
                  >
                    {cd.name}
                  </button>
                  <button
                    className="gf-qty-btn"
                    onClick={() => onSaveDecks(customDecks.filter(x => x.id !== cd.id))}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
