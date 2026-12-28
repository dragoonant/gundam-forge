import { useState, type ReactNode } from 'react';
import { CARDS, type CardDef } from '../data/cards.ts';
import { getCardArtUrl } from './artManifest.ts';
import { CardBack } from './CardBack.tsx';
import { CardFace } from './CardFace.tsx';
import { COLOR_PALETTE, ColorIcon } from './ColorIcon.tsx';

type PinKey = 'lv' | 'cost' | 'color' | 'type' | 'name' | 'traits' | 'link' | 'rules' | 'burst' | 'ap' | 'hp';

interface Specimen {
  cardId: string;
  type: string;
  isLike: string;
  pins: { key: PinKey; label: string; text: string }[];
}

const LV = { key: 'lv' as const, label: 'Lv' };
const COST = { key: 'cost' as const, label: 'Cost' };

const SPECIMENS: Specimen[] = [
  {
    cardId: 'ST01-001',
    type: 'Unit',
    isLike: 'Your creature. It stays on the board and fights.',
    pins: [
      { ...LV, text: 'You must own at least this many Resources to play it. Nothing is spent for Lv.' },
      { ...COST, text: 'How many Resources you rest (turn sideways) to pay for it. They are ready again on your next turn.' },
      { key: 'color', label: 'Color', text: 'A deck may use at most 2 colors.' },
      { key: 'name', label: 'Name', text: 'Up to 4 copies of the same card in a 50-card deck.' },
      { key: 'traits', label: 'Traits', text: 'Team names. Other cards look for them, such as “your White Base Team Units”.' },
      { key: 'link', label: 'Link', text: 'The Pilot this Unit wants. With the right one it can attack on the turn it arrives.' },
      { key: 'rules', label: 'Effects', text: '<Angle brackets> are keywords. 【Square tags】 say when an effect happens. Hover or hold any card to see them explained.' },
      { key: 'ap', label: 'AP', text: 'Attack Power: the damage it deals.' },
      { key: 'hp', label: 'HP', text: 'Hit Points. Damage stays on the Unit; at 0 it is destroyed.' },
    ],
  },
  {
    cardId: 'ST01-010',
    type: 'Pilot',
    isLike: 'An upgrade you attach to a Unit, like equipment.',
    pins: [
      { ...LV, text: 'Resources you must own.' },
      { ...COST, text: 'Resources you rest to pay.' },
      { key: 'burst', label: 'Burst', text: 'A free effect if this card is revealed from one of your broken Shields.' },
      { key: 'rules', label: 'When Paired', text: 'Happens once, when you put the Pilot into a Unit.' },
      { key: 'ap', label: '+AP', text: 'Added to the Unit’s AP.' },
      { key: 'hp', label: '+HP', text: 'Added to the Unit’s HP.' },
    ],
  },
  {
    cardId: 'ST03-013',
    type: 'Command',
    isLike: 'A one-shot spell. Use it, then it goes to the trash.',
    pins: [
      { ...LV, text: 'Resources you must own.' },
      { ...COST, text: 'Resources you rest to pay.' },
      { key: 'burst', label: 'Burst', text: 'Free if it comes from a broken Shield.' },
      { key: 'rules', label: 'Main / Action', text: 'Main: on your own turn. Action: also in the middle of a battle, even on the enemy’s turn.' },
    ],
  },
  {
    cardId: 'GD01-123',
    type: 'Base',
    isLike: 'A fort. It soaks up attacks before your Shields do.',
    pins: [
      { ...LV, text: 'Resources you must own.' },
      { ...COST, text: 'Resources you rest to pay.' },
      { key: 'burst', label: 'Burst', text: 'Arrives free if it is revealed from a broken Shield.' },
      { key: 'rules', label: 'Deploy', text: 'Happens once, when the Base arrives. This is how a Shield can go back to your hand.' },
      { key: 'hp', label: 'HP', text: 'The damage it takes to bring it down. You have one Base at a time; a new one replaces the old one.' },
    ],
  },
];

function AnatomyCard({ spec, active, onPin }: { spec: Specimen; active: PinKey | null; onPin: (k: PinKey) => void }) {
  const card: CardDef = CARDS[spec.cardId];
  const pal = COLOR_PALETTE[card.color];
  const art = getCardArtUrl(card.id);
  const [, burst, rules] = /^(【Burst】[^.]*\.)?\s*(.*)$/s.exec(card.summary)!;

  const pin = (key: PinKey, children: ReactNode, className = '') => {
    const n = spec.pins.findIndex(p => p.key === key);
    if (n < 0) return <span className={`gf-anat-part ${className}`}>{children}</span>;
    return (
      <button
        type="button"
        className={`gf-anat-part has-pin ${className} ${active === key ? 'is-active' : ''}`}
        data-testid={`pin-${card.type}-${key}`}
        aria-label={`${n + 1}: ${spec.pins[n].label}`}
        onClick={e => {
          e.stopPropagation();
          onPin(key);
        }}
      >
        {children}
        <b className="gf-anat-pin">{n + 1}</b>
      </button>
    );
  };

  return (
    <div className="gf-anat-card" style={{ ['--card-accent' as string]: pal.main, ['--card-light' as string]: pal.light }}>
      <div className="gf-anat-top">
        {pin('lv', <>Lv {card.level}</>, 'is-lv')}
        {pin('cost', <>Cost {card.cost}</>, 'is-cost')}
        <span className="gf-anat-type">{card.type}</span>
        {pin('color', <ColorIcon color={card.color} size={20} />, 'is-color')}
      </div>
      <div className="gf-anat-art">{art && <img src={art} alt={card.name} draggable={false} />}</div>
      {pin('name', card.name, 'is-name')}
      {card.traits.length > 0 && pin('traits', card.traits.join(' · '), 'is-traits')}
      {card.linkReqs.length > 0 && pin('link', <>LINK: {card.linkReqs.map(r => r.value).join(' / ')}</>, 'is-link')}
      {burst && pin('burst', burst, 'is-rules')}
      {pin('rules', rules, 'is-rules')}
      <div className="gf-anat-stats">
        {card.type !== 'COMMAND' && card.type !== 'BASE' && pin('ap', <>AP {card.type === 'PILOT' ? '+' : ''}{card.ap}</>, 'is-ap')}
        {card.type !== 'COMMAND' && pin('hp', <>HP {card.type === 'PILOT' ? '+' : ''}{card.hp}</>, 'is-hp')}
      </div>
    </div>
  );
}

interface Zone {
  id: string;
  name: string;
  isLike: string;
  text: string;
}

const ZONES: Zone[] = [
  { id: 'hand', name: 'Your Hand', isLike: 'your hand in any card game', text: 'Drag cards from here onto the board. You start with 5 and draw 1 each turn. At the end of your turn you keep at most 10.' },
  { id: 'resources', name: 'Resources', isLike: 'mana, energy or lands', text: 'You gain 1 automatically every turn, up to 10. Rest them (turn them sideways) to pay Costs. They come from their own small deck, so you can never draw too many or too few.' },
  { id: 'ex', name: 'EX Resource', isLike: 'a bonus coin', text: 'An extra Resource you can spend only once. Whoever goes second starts with one.' },
  { id: 'units', name: 'Your Units', isLike: 'your creature zone', text: 'Six launch pads. A new Unit normally waits one turn before it can attack. A Unit turned sideways is “rested”: it has already acted.' },
  { id: 'foe-units', name: 'Enemy Units', isLike: 'the other side of the table', text: 'You may only attack enemy Units that are rested (turned sideways), unless a card says otherwise.' },
  { id: 'base', name: 'Base', isLike: 'a fort in front of your life points', text: 'Takes the hits first. Everyone starts with a small EX Base with 3 HP.' },
  { id: 'shields', name: 'Shields', isLike: 'life points made of real cards', text: 'Six cards from the top of your deck, face down. Each attack breaks one. With none left, the next hit ends the game.' },
  { id: 'deck', name: 'Deck', isLike: 'your draw pile', text: 'Fifty cards. If it runs out, you lose, but that is rare.' },
  { id: 'trash', name: 'Trash', isLike: 'a discard pile or graveyard', text: 'Used Commands, broken Shields and destroyed Units land here. Some cards can bring them back. Anyone may look through it.' },
  { id: 'exile', name: 'Exile', isLike: 'removed for good', text: 'Cards sent here are out of the game and do not come back.' },
  { id: 'lever', name: 'End Turn', isLike: 'saying “your go”', text: 'Pull it when you are done. Blockers you did not use can still guard you.' },
];

function MiniBoard({ active, onPick }: { active: string; onPick: (id: string) => void }) {
  const zone = (id: string, className: string, label: string, children: ReactNode) => (
    <button
      type="button"
      className={`gf-tour-zone ${className} ${active === id ? 'is-active' : ''}`}
      data-testid={`zone-${id}`}
      onClick={() => onPick(id)}
    >
      <span className="gf-tour-label">{label}</span>
      <span className="gf-tour-body">{children}</span>
    </button>
  );
  const unit = (id: string, rested = false) => (
    <span className="gf-tour-card">
      <CardFace cardId={id} size="slot" rested={rested} disableZoom />
    </span>
  );
  const back = (n: number) => Array.from({ length: n }, (_, i) => <CardBack key={i} size="xs" />);
  return (
    <div className="gf-tour-board">
      {zone('foe-units', 'z-foe', 'ENEMY UNITS', <>{unit('ST03-003', true)}{unit('ST03-005')}{unit('ST03-004')}</>)}
      {zone('shields', 'z-shields', 'SHIELDS', back(6))}
      {zone('base', 'z-base', 'BASE', unit('ST01-015'))}
      {zone('units', 'z-units', 'YOUR UNITS', <>{unit('ST01-001')}{unit('ST01-005')}{unit('GD01-086')}</>)}
      {zone('lever', 'z-lever', 'END TURN', <b>▶</b>)}
      {zone('resources', 'z-res', 'RESOURCES', <span className="gf-tour-gems">{[1, 2, 3, 4, 5].map(i => <i key={i} />)}</span>)}
      {zone('ex', 'z-ex', 'EX', <span className="gf-tour-gems"><i className="is-ex" /></span>)}
      {zone('deck', 'z-deck', 'DECK', back(1))}
      {zone('hand', 'z-hand', 'YOUR HAND', <>{unit('ST01-010')}{unit('ST03-013')}{unit('ST01-002')}</>)}
      {zone('trash', 'z-trash', 'TRASH', unit('ST01-012'))}
      {zone('exile', 'z-exile', 'EXILE', <b>×</b>)}
    </div>
  );
}

export function CardAnatomyLesson({ onBack, onFinished, onNext }: { onBack: () => void; onFinished: () => void; onNext: () => void }) {
  const [part, setPart] = useState<'cards' | 'board'>('cards');
  const [spec, setSpec] = useState(0);
  const [pin, setPin] = useState<PinKey | null>(null);
  const [zone, setZone] = useState(0);

  const s = SPECIMENS[spec];
  const z = ZONES[zone];
  const lastZone = zone === ZONES.length - 1;

  const pickZone = (i: number) => {
    setZone(i);
    if (i === ZONES.length - 1) onFinished();
  };

  return (
    <div className="gf-screen gf-anat" data-testid="anatomy-screen">
      <header className="gf-dojo-head">
        <div>
          <div className="gf-kicker">LESSON 1</div>
          <h2>{part === 'cards' ? 'Reading a Card' : 'Touring the Board'}</h2>
        </div>
        <div className="gf-dojo-head-side">
          <button className="gf-btn-secondary" onClick={onBack}>
            Back to Dojo
          </button>
          {part === 'board' && (
            <button className="gf-btn-secondary" onClick={() => setPart('cards')}>
              ← Cards
            </button>
          )}
          {part === 'cards' ? (
            <button className="gf-btn-primary" data-testid="anatomy-to-board" onClick={() => setPart('board')}>
              Tour the Board →
            </button>
          ) : (
            <button
              className="gf-btn-primary"
              data-testid="anatomy-next"
              onClick={() => {
                onFinished();
                onNext();
              }}
            >
              Next Lesson →
            </button>
          )}
        </div>
      </header>

      {part === 'cards' ? (
        <>
          <div className="gf-anat-tabs" role="tablist">
            {SPECIMENS.map((x, i) => (
              <button
                key={x.cardId}
                role="tab"
                aria-selected={i === spec}
                data-testid={`anatomy-tab-${x.type}`}
                onClick={() => {
                  setSpec(i);
                  setPin(null);
                }}
              >
                {x.type}
              </button>
            ))}
          </div>
          <div className="gf-anat-body">
            <div className="gf-anat-row">
              {SPECIMENS.map((x, i) => (
                <div
                  key={x.cardId}
                  className={`gf-anat-col ${i === spec ? 'is-active' : ''}`}
                  onClick={() => {
                    setSpec(i);
                    setPin(null);
                  }}
                >
                  <h3>{x.type}</h3>
                  <p>{x.isLike}</p>
                  <AnatomyCard
                    spec={x}
                    active={i === spec ? pin : null}
                    onPin={k => {
                      setSpec(i);
                      setPin(k);
                    }}
                  />
                </div>
              ))}
            </div>
            <section className="gf-anat-legend" data-testid="anatomy-legend">
              <h3>{s.type} card, number by number</h3>
              <ol>
                {s.pins.map((p, i) => (
                  <li key={p.key} className={pin === p.key ? 'is-active' : ''} onClick={() => setPin(p.key)}>
                    <b className="gf-anat-pin">{i + 1}</b>
                    <span>
                      <strong>{p.label}</strong> {p.text}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </>
      ) : (
        <div className="gf-tour">
          <MiniBoard active={z.id} onPick={id => pickZone(ZONES.findIndex(x => x.id === id))} />
          <section className="gf-tour-info" data-testid="tour-info" aria-live="polite">
            <div className="gf-kicker">
              {zone + 1} OF {ZONES.length}
            </div>
            <h3>{z.name}</h3>
            <p className="gf-tour-like">Think of it as {z.isLike}.</p>
            <p>{z.text}</p>
            <div className="gf-tour-btns">
              <button className="gf-btn-secondary" disabled={zone === 0} onClick={() => pickZone(zone - 1)}>
                ← Previous
              </button>
              <button className="gf-btn-primary" data-testid="tour-next" disabled={lastZone} onClick={() => pickZone(zone + 1)}>
                {lastZone ? '✓ Tour complete' : 'Next Area →'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
