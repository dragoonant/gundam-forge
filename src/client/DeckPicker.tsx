import { useEffect, useMemo, useRef, useState } from 'react';
import { CARDS, type CardColor } from '../data/cards.ts';
import { DECKS, expandDeck, type DeckCategory } from '../data/decks.ts';
import type { AiDifficulty } from '../engine/index.ts';
import { CardFace } from './CardFace.tsx';
import { ColorIcon } from './ColorIcon.tsx';
import { getCardArtUrl } from './artManifest.ts';
import { getAttackVideoUrl } from './attackVideos.ts';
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

interface DeckStats {
  speed: number;
  defense: number;
  removal: number;
  boss: number;
  link: number;
}

interface DeckOption {
  id: string;
  name: string;
  archetype: string;
  tagline: string;
  colors: CardColor[];
  featuredCardId: string;
  category: DeckCategory | 'Custom';
  source?: string;
  cards: string[];
  entries: Array<{ cardId: string; qty: number }>;
  counts: { UNIT: number; PILOT: number; COMMAND: number; BASE: number };
  aces: string[];
  stats: DeckStats;
  isCustom: boolean;
}

type CategoryFilter = 'ALL' | DeckCategory;

const ARCHETYPE_BY_ID: Record<string, string> = {
  'white-base-aerial': 'Tempo Control',
  'wing-zero-ew': 'Midrange Closer',
  'zeon-crimson-rush': 'Aggro Swarm',
  'seed-strike-freedom': 'Blocker Fortress',
  'tekkadan-iron-bloom': 'Berserker Beatdown',
  'celestial-being-transam': 'Trans-Am Overdrive',
  'destiny-ignition-zaft': 'Graveyard Combo',
  'unicorn-newtype-pulse': 'Lockdown Control',
  'cca-nu-sazabi': 'Heavy Finisher',
  'mobile-fighter-g': 'Spell Combo',
  'titans-the-o-dominion': 'Attritional Control',
  'stardust-gquuuuuux-blitz': 'Hyper Blitz',
  'oz-epyon-tallgeese': 'Duelist Reset',
  'gundam-x-v2-satellite': 'Satellite Finisher',
  'turn-a-moonlight-butterfly': 'Keyword Toolbox',
  'wfm-calibarn-pharact': 'EX Resource Engine',
  'hathaway-xi-penelope': 'Supersonic Tempo',
  'oyw-zeong-elmeth-kampfer': 'Newtype Token Swarm',
  'double-zeta-neo-zeong': 'Hyper Burn Boss',
  'zaft-le-creuset-red': 'Mono-Red Support',
  'gjallarhorn-bael-kimaris': 'Knightly Aggro',
  'gundam-age-generations': 'Generational Taunt',
  'aquatic-assault': 'Marine Swarm',
  'maxter-fighters': 'Fighter Spells',
  'gyan-neo-zeon': 'Sacrifice Engine',
  'tekkadan-heavy': 'Small-Unit Hunter',
  'aerial-rick-dias': 'Effect Damage',
  'league-militaire': 'Rest and Breach',
  'banshee-throne': 'Trash Fuel',
  'orb-akatsuki': 'Orb Ramp',
  'endless-waltz-team': 'Team Tactics',
  'federation-swarm': 'Low-Cost Swarm',
  'titans-jupitris': 'Repair Wall',
  'phantom-pain': 'Hand Pressure',
  'gd07-08th-ms-team': '08th MS Midrange',
  'gd07-g-gundam-aggro': 'Blazing Fighter Aggro',
  'gd07-celestial-being': 'GN Drive Ping Control',
  'gd07-gundam-age': 'AGE-3 Ramp & Swap',
};

function clampStat(v: number): number {
  return Math.max(32, Math.min(98, Math.round(v)));
}

function analyzeDeckCards(cards: string[]): {
  colors: CardColor[];
  counts: { UNIT: number; PILOT: number; COMMAND: number; BASE: number };
  aces: string[];
  entries: Array<{ cardId: string; qty: number }>;
  stats: DeckStats;
} {
  const counts = { UNIT: 0, PILOT: 0, COMMAND: 0, BASE: 0 };
  const colorTotals = new Map<CardColor, number>();
  const qtyById = new Map<string, number>();

  let lowCurveUnits = 0;
  let blockerCards = 0;
  let repairCards = 0;
  let actionCommands = 0;
  let removalScore = 0;
  let highBossCards = 0;
  let closerKeywords = 0;
  let linkUnits = 0;
  let pilotCards = 0;

  for (const id of cards) {
    qtyById.set(id, (qtyById.get(id) ?? 0) + 1);
    const c = CARDS[id];
    if (!c) continue;
    counts[c.type] += 1;
    colorTotals.set(c.color, (colorTotals.get(c.color) ?? 0) + 1);

    if (c.type === 'UNIT') {
      if (c.level <= 3) lowCurveUnits += 1;
      if (c.level >= 5 || c.ap >= 5) highBossCards += 1;
      if (c.linkReqs.length > 0) linkUnits += 1;
    }
    if (c.type === 'PILOT' || c.commandPilotName) pilotCards += 1;
    if (c.type === 'COMMAND' && c.timings.includes('Action')) actionCommands += 1;

    const sum = c.summary.toLowerCase();
    if (/deal \d+ damage|\bhit an? |for 4\b|destroy|(?:return|send) .* to hand|return .* to .* hand|rest \d|rest an(?:y| enemy)|ap-/.test(sum)) {
      removalScore += c.type === 'COMMAND' ? 2.2 : 1.1;
    }

    for (const kw of c.keywords) {
      if (kw.name === 'Blocker') blockerCards += 1;
      if (kw.name === 'Repair') repairCards += 1;
      if (kw.name === 'Suppression' || kw.name === 'High-Maneuver' || kw.name === 'Breach') {
        closerKeywords += 1;
      }
    }
  }

  const colors = [...colorTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([c]) => c);

  const entries = [...qtyById.entries()]
    .map(([cardId, qty]) => ({ cardId, qty }))
    .sort((a, b) => {
      const ca = CARDS[a.cardId];
      const cb = CARDS[b.cardId];
      const typeOrder = { UNIT: 0, PILOT: 1, COMMAND: 2, BASE: 3 };
      const td = (ca ? typeOrder[ca.type] : 9) - (cb ? typeOrder[cb.type] : 9);
      if (td !== 0) return td;
      return (cb?.level ?? 0) - (ca?.level ?? 0);
    });

  const aceNames: string[] = [];
  for (const e of entries) {
    const c = CARDS[e.cardId];
    if (!c || c.type !== 'UNIT') continue;
    if ((c.rarity === 'LR' || c.level >= 5) && !aceNames.includes(c.name)) {
      aceNames.push(c.name);
      if (aceNames.length >= 3) break;
    }
  }

  const stats: DeckStats = {
    speed: clampStat(38 + lowCurveUnits * 2.6 + (counts.UNIT - 28) * 1.6),
    defense: clampStat(36 + blockerCards * 3.8 + repairCards * 3.2 + counts.BASE * 6.5),
    removal: clampStat(36 + counts.COMMAND * 4.5 + actionCommands * 4.2 + removalScore * 1.4),
    boss: clampStat(40 + highBossCards * 3.1 + closerKeywords * 2.8),
    link: clampStat(42 + pilotCards * 3.6 + Math.min(linkUnits, 18) * 1.3),
  };

  return {
    colors: colors.length > 0 ? colors : ['Blue', 'White'],
    counts,
    aces: aceNames.length > 0 ? aceNames : [CARDS[cards[0]]?.name ?? 'Mobile Suit'],
    entries,
    stats,
  };
}

const TELEMETRY_ROWS: Array<{ key: keyof DeckStats; label: string }> = [
  { key: 'speed', label: 'Speed / Tempo' },
  { key: 'defense', label: 'Defense / Blockers' },
  { key: 'removal', label: 'Removal / Counters' },
  { key: 'boss', label: 'Boss Finishers' },
  { key: 'link', label: 'Link Synergy' },
];

const DIFFICULTY_INFO: Record<AiDifficulty, string> = {
  easy: 'Relaxed beginner pace — ideal for testing new Links & Bursts.',
  normal: 'Balanced 1-ply opponent with solid fundamentals.',
  hard: 'Tactical 2-ply AI — guards Base, holds Blockers, saves Action counters & hunts bosses.',
};

function HangarHeroMedia({
  cardId,
  deckName,
  side,
}: {
  cardId: string;
  deckName: string;
  side: 'player' | 'opp';
}) {
  const artUrl = getCardArtUrl(cardId);
  const videoUrl = getAttackVideoUrl(cardId);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    setVideoFailed(false);
  }, [videoUrl]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !videoUrl || videoFailed || reducedMotion) return;
    el.muted = true;
    el.currentTime = 0;
    const p = el.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {});
    }
  }, [videoUrl, videoFailed, reducedMotion]);

  if (videoUrl && !videoFailed && !reducedMotion) {
    return (
      <>
        {artUrl && <img className="gf-hangar-hero-img" src={artUrl} alt="" aria-hidden="true" draggable={false} />}
        <video
          key={videoUrl}
          ref={videoRef}
          className="gf-hangar-hero-video"
          data-testid={side === 'player' ? 'player-hero-video' : 'opp-hero-video'}
          src={videoUrl}
          poster={artUrl ?? undefined}
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          aria-label={deckName}
          onError={() => setVideoFailed(true)}
        />
      </>
    );
  }

  if (artUrl) {
    return <img className="gf-hangar-hero-img" src={artUrl} alt={deckName} draggable={false} />;
  }
  return <div className="gf-hangar-hero-fallback">{deckName}</div>;
}

export function DeckPicker({ customDecks, hasActiveSave, onStartDuel, onBack }: DeckPickerProps) {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');

  const allBuiltInOptions = useMemo<DeckOption[]>(
    () =>
      DECKS.map(d => {
        const cards = expandDeck(d.entries);
        const info = analyzeDeckCards(cards);
        return {
          id: d.id,
          name: d.name,
          archetype: ARCHETYPE_BY_ID[d.id] ?? 'Competitive Meta',
          tagline: d.tagline,
          colors: d.colors,
          featuredCardId: d.featuredCardId,
          category: d.category,
          source: d.source,
          cards,
          entries: info.entries,
          counts: info.counts,
          aces: info.aces,
          stats: info.stats,
          isCustom: false,
        };
      }),
    []
  );

  const builtInOptions = useMemo<DeckOption[]>(
    () =>
      categoryFilter === 'ALL'
        ? allBuiltInOptions
        : allBuiltInOptions.filter(d => d.category === categoryFilter),
    [allBuiltInOptions, categoryFilter]
  );

  const playerOptions = useMemo<DeckOption[]>(() => {
    const customs: DeckOption[] = customDecks
      .filter(cd => Object.values(cd.cards).reduce((a, b) => a + b, 0) === 50)
      .map(cd => {
        const expanded: string[] = [];
        for (const [cid, qty] of Object.entries(cd.cards)) {
          for (let i = 0; i < qty; i++) expanded.push(cid);
        }
        const info = analyzeDeckCards(expanded);
        const featEntry = info.entries.find(e => CARDS[e.cardId]?.type === 'UNIT') ?? info.entries[0];
        return {
          id: cd.id,
          name: `${cd.name} (Custom)`,
          archetype: 'Custom Hangar Build',
          tagline: `${info.colors.join(' / ')} • Custom 50-card tournament list`,
          colors: info.colors,
          featuredCardId: featEntry?.cardId ?? 'ST01-001',
          category: 'Custom',
          cards: expanded,
          entries: info.entries,
          counts: info.counts,
          aces: info.aces,
          stats: info.stats,
          isCustom: true,
        };
      });
    return categoryFilter === 'ALL' ? [...builtInOptions, ...customs] : builtInOptions;
  }, [builtInOptions, customDecks, categoryFilter]);

  const [playerDeckId, setPlayerDeckId] = useState(DECKS[0].id);
  const [oppDeckId, setOppDeckId] = useState(DECKS[2].id);
  const [difficulty, setDifficulty] = useState<AiDifficulty>('normal');
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [peekDeck, setPeekDeck] = useState<DeckOption | null>(null);

  const myDeck = playerOptions.find(d => d.id === playerDeckId) ?? playerOptions[0];
  const oppDeck =
    builtInOptions.find(d => d.id === oppDeckId) ??
    builtInOptions[Math.min(2, builtInOptions.length - 1)] ??
    builtInOptions[0];

  const handleCategoryChange = (nextCat: CategoryFilter) => {
    setCategoryFilter(nextCat);
    const nextBuiltIn =
      nextCat === 'ALL' ? allBuiltInOptions : allBuiltInOptions.filter(d => d.category === nextCat);
    if (nextBuiltIn.length > 0) {
      if (!nextBuiltIn.some(d => d.id === playerDeckId)) {
        setPlayerDeckId(nextBuiltIn[0].id);
      }
      if (!nextBuiltIn.some(d => d.id === oppDeckId)) {
        setOppDeckId(nextBuiltIn[nextBuiltIn.length > 1 ? 1 : 0].id);
      }
    }
  };

  const cycleDeck = (side: 'player' | 'opp', delta: number) => {
    const pool = side === 'player' ? playerOptions : builtInOptions;
    const curId = side === 'player' ? myDeck.id : oppDeck.id;
    const idx = pool.findIndex(d => d.id === curId);
    const next = pool[(idx + delta + pool.length) % pool.length];
    if (side === 'player') setPlayerDeckId(next.id);
    else setOppDeckId(next.id);
  };

  const surpriseMe = () => {
    const pIdx = Math.floor(Math.random() * playerOptions.length);
    let oIdx = Math.floor(Math.random() * builtInOptions.length);
    if (builtInOptions[oIdx].id === playerOptions[pIdx].id) {
      oIdx = (oIdx + 1) % builtInOptions.length;
    }
    setPlayerDeckId(playerOptions[pIdx].id);
    setOppDeckId(builtInOptions[oIdx].id);
  };

  const swapSides = () => {
    const targetOpp = builtInOptions.find(d => d.id === myDeck.id);
    setPlayerDeckId(oppDeck.id);
    if (targetOpp) setOppDeckId(targetOpp.id);
  };

  const mirrorMatch = () => {
    const matchInBuiltIn = builtInOptions.find(d => d.id === myDeck.id);
    if (matchInBuiltIn) {
      setOppDeckId(matchInBuiltIn.id);
    } else {
      setPlayerDeckId(oppDeck.id);
    }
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
      oppCards: oppDeck.cards,
      difficulty,
    });
  };

  const renderHangarBay = (side: 'player' | 'opp', deck: DeckOption, pool: DeckOption[]) => {
    const isPlayer = side === 'player';
    const idx = pool.findIndex(d => d.id === deck.id);

    return (
      <section
        className={`gf-hangar-bay ${isPlayer ? 'is-player-bay' : 'is-opp-bay'}`}
        data-testid={isPlayer ? 'player-hangar-bay' : 'opp-hangar-bay'}
      >
        <div className="gf-hangar-head">
          <span className={`gf-hangar-tag ${isPlayer ? 'is-you' : 'is-cpu'}`}>
            {isPlayer ? 'YOUR HANGAR BAY' : 'ENEMY HANGAR BAY'}
          </span>
          <span className="gf-hangar-counter">
            {idx + 1} / {pool.length}
          </span>
        </div>

        {/* Hero MGSD Ace Animated Showcase */}
        <div className="gf-hangar-hero">
          <HangarHeroMedia cardId={deck.featuredCardId} deckName={deck.name} side={side} />
          <div className="gf-hangar-hero-scrim" />
          <button
            type="button"
            className="gf-carousel-nav is-prev"
            aria-label={isPlayer ? 'Previous player deck' : 'Previous opponent deck'}
            onClick={() => cycleDeck(side, -1)}
          >
            ‹
          </button>
          <button
            type="button"
            className="gf-carousel-nav is-next"
            aria-label={isPlayer ? 'Next player deck' : 'Next opponent deck'}
            onClick={() => cycleDeck(side, 1)}
          >
            ›
          </button>
          <div className="gf-hangar-hero-overlay">
            <div className="gf-hangar-hero-badges">
              <span className="gf-hangar-archetype">{deck.archetype}</span>
              {deck.category === 'GD07 Preview / Theorycraft' && (
                <span className="gf-gd07-badge">GD07 Preview / Theorycraft</span>
              )}
            </div>
            <h3 className="gf-hangar-title">{deck.name}</h3>
          </div>
        </div>

        {/* Colors, Tagline, Aces & Peek */}
        <div className="gf-hangar-meta">
          <div className="gf-hangar-meta-top">
            <div className="gf-hangar-color-pills">
              {deck.colors.map(c => (
                <span key={c} className="gf-hangar-color-pill">
                  <ColorIcon color={c} size={14} />
                  <span>{c}</span>
                </span>
              ))}
            </div>
            <button
              type="button"
              className="gf-hud-btn"
              data-testid={isPlayer ? 'peek-player-deck' : 'peek-opp-deck'}
              onClick={() => setPeekDeck(deck)}
            >
              PEEK 50
            </button>
          </div>

          <p className="gf-hangar-tagline">{deck.tagline}</p>

          <div className="gf-hangar-aces">
            {deck.aces.map(ace => (
              <span key={ace} className="gf-hangar-ace-chip">
                {ace}
              </span>
            ))}
          </div>

          {/* 50-Card Composition Strip */}
          <div className="gf-comp-strip">
            <div className="gf-comp-bar">
              <span className="gf-comp-u" style={{ width: `${(deck.counts.UNIT / 50) * 100}%` }} />
              <span className="gf-comp-p" style={{ width: `${(deck.counts.PILOT / 50) * 100}%` }} />
              <span className="gf-comp-c" style={{ width: `${(deck.counts.COMMAND / 50) * 100}%` }} />
              <span className="gf-comp-b" style={{ width: `${(deck.counts.BASE / 50) * 100}%` }} />
            </div>
            <div className="gf-comp-legend">
              <span><strong className="gf-c-u">{deck.counts.UNIT}</strong> Units</span>
              <span><strong className="gf-c-p">{deck.counts.PILOT}</strong> Pilots</span>
              <span><strong className="gf-c-c">{deck.counts.COMMAND}</strong> Cmds</span>
              <span><strong className="gf-c-b">{deck.counts.BASE}</strong> Bases</span>
            </div>
          </div>
        </div>

        {/* Quick-Jump Thumbnail Filmstrip */}
        <div className="gf-hangar-strip-wrap">
          <div className="gf-hangar-strip-label">QUICK JUMP ({pool.length} DECKS)</div>
          <div className="gf-hangar-filmstrip">
            {pool.map(d => {
              const thumb = getCardArtUrl(d.featuredCardId);
              const active = d.id === deck.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  aria-label={`Select ${d.name}`}
                  className={`gf-hangar-thumb ${active ? 'is-active' : ''}`}
                  onClick={() => (isPlayer ? setPlayerDeckId(d.id) : setOppDeckId(d.id))}
                >
                  {thumb ? (
                    <img src={thumb} alt="" draggable={false} />
                  ) : (
                    <span>{d.name.slice(0, 3)}</span>
                  )}
                  {d.isCustom && <span className="gf-thumb-custom">C</span>}
                  {d.category === 'GD07 Preview / Theorycraft' && <span className="gf-thumb-gd07">07</span>}
                </button>
              );
            })}
          </div>
        </div>
      </section>
    );
  };

  return (
    <div className="gf-screen gf-picker-screen" data-testid="deck-picker">
      <div className="gf-page-header gf-hangar-page-header">
        <div>
          <span className="gf-kicker">ORBITAL HANGAR • QUICK DUEL BRIEFING</span>
          <h2>SELECT MOBILE SUIT DECKS</h2>
        </div>
        <div className="gf-category-bar" data-testid="deck-category-filter" role="tablist" aria-label="Deck Format Category">
          {(
            [
              { id: 'ALL', label: `All Decks (${allBuiltInOptions.length})` },
              {
                id: 'Standard Meta',
                label: `Legal Sets (${allBuiltInOptions.filter(d => d.category === 'Standard Meta').length})`,
              },
              {
                id: 'GD07 Preview / Theorycraft',
                label: `GD07 Preview / Theorycraft (${allBuiltInOptions.filter(d => d.category === 'GD07 Preview / Theorycraft').length})`,
              },
            ] as const
          ).map(tab => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={categoryFilter === tab.id}
              data-testid={`cat-tab-${tab.id === 'ALL' ? 'all' : tab.id === 'Standard Meta' ? 'legal' : 'gd07'}`}
              className={`gf-cat-btn ${categoryFilter === tab.id ? 'is-active' : ''} ${tab.id === 'GD07 Preview / Theorycraft' ? 'is-gd07' : ''}`}
              onClick={() => handleCategoryChange(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="gf-header-btns">
          <button type="button" className="gf-btn-secondary" onClick={surpriseMe}>
            Randomize
          </button>
          <button type="button" className="gf-btn-secondary" onClick={onBack}>
            Back
          </button>
        </div>
      </div>

      {/* CONCEPT C: DUAL HANGAR CAROUSEL & HEAD-TO-HEAD MATCHUP RADAR */}
      <div className="gf-hangar-grid">
        {renderHangarBay('player', myDeck, playerOptions)}

        {/* Center Matchup Telemetry & Launch Core */}
        <aside className="gf-telemetry-core" data-testid="matchup-telemetry">
          <div className="gf-telemetry-head">
            <span className="gf-kicker">MATCHUP TELEMETRY</span>
            <div className="gf-telemetry-vs">
              <span className="gf-t-you">YOU</span>
              <span className="gf-t-vs">VS</span>
              <span className="gf-t-cpu">CPU</span>
            </div>
          </div>

          <div className="gf-radar-bars">
            {TELEMETRY_ROWS.map(row => {
              const pv = myDeck.stats[row.key];
              const ov = oppDeck.stats[row.key];
              return (
                <div key={row.key} className="gf-radar-row">
                  <div className="gf-radar-labels">
                    <span className="gf-radar-val is-you">{pv}</span>
                    <span className="gf-radar-name">{row.label}</span>
                    <span className="gf-radar-val is-cpu">{ov}</span>
                  </div>
                  <div className="gf-radar-track">
                    <div className="gf-radar-half is-left">
                      <div className="gf-radar-fill is-you" style={{ width: `${pv}%` }} />
                    </div>
                    <div className="gf-radar-half is-right">
                      <div className="gf-radar-fill is-cpu" style={{ width: `${ov}%` }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="gf-telemetry-controls">
            <div className="gf-telemetry-diff-label">AI DIFFICULTY</div>
            <div className="gf-telemetry-diff-row">
              {(['easy', 'normal', 'hard'] as AiDifficulty[]).map(d => (
                <button
                  key={d}
                  type="button"
                  className={`gf-diff-btn ${difficulty === d ? 'is-active' : ''}`}
                  onClick={() => setDifficulty(d)}
                >
                  {d.toUpperCase()}
                </button>
              ))}
            </div>
            <p className="gf-telemetry-diff-desc">{DIFFICULTY_INFO[difficulty]}</p>

            <div className="gf-telemetry-quick-row">
              <button type="button" className="gf-hud-btn" onClick={swapSides}>
                SWAP SIDES
              </button>
              <button type="button" className="gf-hud-btn" onClick={mirrorMatch}>
                MIRROR MATCH
              </button>
            </div>

            <button
              type="button"
              className="gf-btn-primary gf-hangar-launch-btn"
              data-testid="start-duel-btn"
              onClick={launch}
            >
              {confirmReplace ? 'REPLACE SAVED MATCH & SORTIE!' : 'LAUNCH SORTIE'}
            </button>
            <div className="gf-launch-sub">
              {myDeck.name} vs {oppDeck.name}
            </div>
          </div>
        </aside>

        {renderHangarBay('opp', oppDeck, builtInOptions)}
      </div>

      {/* PEEK 50-CARD DECKLIST MODAL (Visual Cards with Hover/Hold Zoom + Keyword Guide!) */}
      {peekDeck && (
        <div className="gf-modal-backdrop" onClick={() => setPeekDeck(null)}>
          <div
            className="gf-modal-panel gf-modal-wide"
            data-testid="deck-peek-modal"
            onClick={e => e.stopPropagation()}
          >
            <div className="gf-modal-top-row">
              <div>
                <h2 className="gf-modal-title">{peekDeck.name}</h2>
                <p className="gf-modal-sub">
                  {peekDeck.archetype} • {peekDeck.tagline} (Hover or tap-and-hold any card to inspect)
                </p>
                {peekDeck.source && <p className="gf-deck-source-line">Source: {peekDeck.source}</p>}
              </div>
              <button type="button" className="gf-hud-btn" onClick={() => setPeekDeck(null)}>
                CLOSE
              </button>
            </div>
            <div className="gf-card-grid">
              {peekDeck.entries.map(e => (
                <CardFace key={e.cardId} cardId={e.cardId} size="md" countBadge={e.qty} />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
