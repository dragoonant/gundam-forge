import { useEffect, useState } from 'react';
import { CARDS, type CardColor } from '../data/cards.ts';
import { DECKS } from '../data/decks.ts';
import { RELEASE } from '../release.ts';
import { CardFace } from './CardFace.tsx';
import { ColorIcon } from './ColorIcon.tsx';
import type { SavedMatchEnvelope } from './storage.ts';
import { TITLE_VIDEO_SCENES } from './titleVideos.ts';

interface TitleScreenProps {
  savedMatch: SavedMatchEnvelope | null;
  saveError: string | null;
  hasCup: boolean;
  onContinue: () => void;
  onDiscardSave: () => void;
  lessonsDone: number;
  lessonsTotal: number;
  onOpenDojo: () => void;
  onOpenDuel: () => void;
  onOpenCup: () => void;
  onOpenBuilder: () => void;
  onOpenHelp: () => void;
  onOpenJukebox: () => void;
}

const ALL_COLORS: CardColor[] = ['Blue', 'Green', 'Red', 'White', 'Purple'];

export function TitleScreen({
  savedMatch,
  saveError,
  hasCup,
  onContinue,
  onDiscardSave,
  lessonsDone,
  lessonsTotal,
  onOpenDojo,
  onOpenDuel,
  onOpenCup,
  onOpenBuilder,
  onOpenHelp,
  onOpenJukebox,
}: TitleScreenProps) {
  const [sceneIdx, setSceneIdx] = useState(0);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      setSceneIdx(prev => (prev + 1) % TITLE_VIDEO_SCENES.length);
    }, 9500);
    return () => window.clearInterval(id);
  }, []);

  const scene = TITLE_VIDEO_SCENES[sceneIdx];
  const hasAnyVideo = TITLE_VIDEO_SCENES.some(s => Boolean(s.url));

  return (
    <div className="gf-screen gf-title-screen" data-testid="title-screen">
      {/* Full-bleed cross-fading Gemini Mecha Battle Video backdrop (M11 parity) */}
      <div className="gf-title-backdrop" aria-hidden="true">
        {hasAnyVideo ? (
          TITLE_VIDEO_SCENES.map((sc, i) =>
            sc.url ? (
              <video
                key={sc.id}
                className={`gf-title-video ${i === sceneIdx ? 'is-visible' : ''}`}
                src={sc.url}
                autoPlay
                loop
                muted
                playsInline
              />
            ) : null
          )
        ) : (
          <div className="gf-title-cel-stage" />
        )}
        <div className="gf-title-scrim" />
        <div className="gf-title-slash-lines" />
      </div>

      {/* Main Centered Content Column (flex column, zero horizontal clipping on tablet/phone!) */}
      <div className="gf-title-inner">
        {/* Hero Crest + Flanking Holo Showcase Cards */}
        <div className="gf-hero-row">
          <div className="gf-flank-card gf-flank-left">
            <CardFace cardId={scene.leftCardId} size="md" />
          </div>

          <div className="gf-brand-lockup">
            <div className="gf-vcrest-emblem" aria-hidden="true">
              <svg viewBox="0 0 120 44" width="96" height="36">
                <polygon points="60,34 8,8 22,4 60,22 98,4 112,8" fill="#facc15" stroke="#050811" strokeWidth="3" />
                <polygon points="60,12 72,30 60,40 48,30" fill="#ef4444" stroke="#050811" strokeWidth="2.5" />
                <polygon points="60,18 66,28 60,34 54,28" fill="#38bdf8" />
              </svg>
            </div>
            <div className="gf-release-badge" data-testid="release-version-badge">
              <strong>v{RELEASE.version}</strong>
              <span aria-hidden="true"> · </span>
              <span>{RELEASE.title}</span>
            </div>
            <div className="gf-kicker">BANDAI GCG 2026 META • 1:1 OFFICIAL RULES</div>
            <h1 className="gf-logo-title">
              <span className="gf-logo-gundam">GUNDAM</span>
              <span className="gf-logo-forge">FORGE</span>
            </h1>
            <div className="gf-faction-strip">
              {ALL_COLORS.map(c => (
                <span key={c} className="gf-faction-chip">
                  <ColorIcon color={c} size={15} />
                  <span>{c.toUpperCase()}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="gf-flank-card gf-flank-right">
            <CardFace cardId={scene.rightCardId} size="md" />
          </div>
        </div>

        {/* Rule 22: Corrupt Save Notice */}
        {saveError && (
          <div className="gf-continue-banner is-error" data-testid="corrupt-save-banner">
            <div>
              <strong>Saved Match Unreadable:</strong> {saveError}
            </div>
            <button className="gf-btn-secondary" onClick={onDiscardSave}>
              Discard Corrupt Save
            </button>
          </div>
        )}

        {/* Rule 22: Continue Match Banner naming both sides, turn, shields, and saved timestamp */}
        {savedMatch && (
          <div className="gf-continue-banner" data-testid="continue-banner">
            <div className="gf-continue-meta">
              <span className="gf-continue-kicker">
                SAVED {savedMatch.mode === 'cup' ? 'ORBITAL CUP' : 'DUEL'} • TURN {savedMatch.state.turn} •{' '}
                {savedMatch.state.activeSeat === 0 ? 'YOUR TURN' : 'AI TURN'}
              </span>
              <strong>
                {savedMatch.config.deckNames[0]} vs {savedMatch.config.deckNames[1]}
              </strong>
              <span className="gf-continue-sub">
                Shields {savedMatch.state.players[0].shields.length} – {savedMatch.state.players[1].shields.length} • Saved{' '}
                {new Date(savedMatch.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
            <div className="gf-continue-btns">
              <button className="gf-btn-primary" data-testid="continue-match-btn" onClick={onContinue}>
                Continue Match
              </button>
              {!confirmDiscard ? (
                <button className="gf-btn-secondary" onClick={() => setConfirmDiscard(true)}>
                  Discard
                </button>
              ) : (
                <button
                  className="gf-btn-danger"
                  onClick={() => {
                    setConfirmDiscard(false);
                    onDiscardSave();
                  }}
                >
                  Confirm Discard
                </button>
              )}
            </div>
          </div>
        )}

        {/* Cel-Glass Mode Cards */}
        <div className="gf-mode-grid" data-testid="mode-grid">
          <button className="gf-mode-card gf-mode-blue gf-mode-primary" data-testid="mode-duel" onClick={onOpenDuel}>
            <span className="gf-mode-code">SORTIE 01</span>
            <strong>Quick Duel vs AI</strong>
            <span>{DECKS.length} live 2026 meta decks across all 5 colors • Easy / Normal / Hard</span>
          </button>

          <button className="gf-mode-card gf-mode-gold" data-testid="mode-dojo" onClick={onOpenDojo}>
            <span className="gf-mode-code">{lessonsDone === 0 ? 'NEW? START HERE' : `${lessonsDone} OF ${lessonsTotal} DONE`}</span>
            <strong>Tutorial Dojo</strong>
            <span>{lessonsTotal} short hands-on lessons, from reading a card to winning a game</span>
          </button>

          <button className="gf-mode-card gf-mode-red" data-testid="mode-cup" onClick={onOpenCup}>
            <span className="gf-mode-code">SORTIE 02</span>
            <strong>Orbital Cup {hasCup ? '(Active)' : ''}</strong>
            <span>3-round colony bracket escalating from Easy to Hard</span>
          </button>

          <button className="gf-mode-card gf-mode-purple" data-testid="mode-builder" onClick={onOpenBuilder}>
            <span className="gf-mode-code">SORTIE 03</span>
            <strong>Deck Builder</strong>
            <span>Build legal 50-card / 2-color decks from all {Object.keys(CARDS).length} authored cards</span>
          </button>

          <button className="gf-mode-card gf-mode-green" data-testid="mode-rules" onClick={onOpenHelp}>
            <span className="gf-mode-code">BRIEFING</span>
            <strong>How to Play</strong>
            <span>Official GCG rules, Link Units, Keywords &amp; touch/mouse controls</span>
          </button>
        </div>

        {/* Scene Switcher Pill & Non-Affiliation Footer */}
        <div className="gf-title-footer">
          <div className="gf-scene-switcher">
            {TITLE_VIDEO_SCENES.map((sc, idx) => (
              <button
                key={sc.id}
                className={`gf-scene-pill ${idx === sceneIdx ? 'is-active' : ''}`}
                onClick={() => setSceneIdx(idx)}
              >
                {sc.label}
              </button>
            ))}
            <button
              className="gf-scene-pill gf-scene-pill-bgm"
              data-testid="bgm-jukebox-btn"
              onClick={onOpenJukebox}
            >
              ♪ Soundtrack (8)
            </button>
          </div>
          <p className="gf-legal-note">
            Unofficial, non-commercial fan project by <strong>evilgouki</strong> • Not affiliated with Bandai, Sotsu, or Sunrise •{' '}
            <a href="./sounds.html">Audio Audition</a>
          </p>
        </div>
      </div>
    </div>
  );
}
