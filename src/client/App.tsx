import { useCallback, useEffect, useRef, useState } from 'react';
import { chooseAiAction } from '../ai/decider.ts';
import type { AiWorkerRequest, AiWorkerResponse } from '../ai/worker.ts';
import { soundDirector } from '../audio/audio.ts';
import { CARDS } from '../data/cards.ts';
import { DECKS, expandDeck } from '../data/decks.ts';
import {
  apply,
  createCup,
  createMatch,
  getActingSeat,
  makeTrace,
  recordCupResult,
  type Action,
  type AiDifficulty,
  type CupState,
  type GameState,
  type MatchConfig,
  type Seat,
} from '../engine/index.ts';
import { BattleArena } from './BattleArena.tsx';
import { BgmJukeboxModal } from './BgmJukeboxModal.tsx';
import { useBattleStage } from './battleBeats.ts';
import { CardZoomProvider } from './CardZoom.tsx';
import { CupBracket } from './CupBracket.tsx';
import { DeckBuilder } from './DeckBuilder.tsx';
import { DeckPicker } from './DeckPicker.tsx';
import { HowToPlayModal } from './HowToPlayModal.tsx';
import { CardAnatomyLesson } from './CardAnatomyLesson.tsx';
import { TitleScreen } from './TitleScreen.tsx';
import { ANATOMY_ID, LESSON_COUNT, LessonCoach, TutorialDojoScreen } from './TutorialDojo.tsx';
import { advanceStep, enemyMove, LESSONS } from '../tutorial/lessons.ts';
import {
  clearSave,
  readCup,
  readCustomDecks,
  readPrefs,
  readSave,
  readTutorialProgress,
  writeCup,
  writeCustomDecks,
  writePrefs,
  writeSave,
  writeTutorialProgress,
  type CustomDeck,
  type SavedMatchEnvelope,
  type UserPrefs,
} from './storage.ts';

type Screen = 'title' | 'picker' | 'builder' | 'cup' | 'battle' | 'dojo' | 'anatomy';

interface LessonRun {
  id: string;
  step: number;
  /** Counts replays, so each attempt mounts a fresh board. */
  attempt: number;
  /** "Keep Playing": the script is over and the normal AI has taken the enemy seat. */
  free: boolean;
  nudge: { text: string; n: number } | null;
}

interface PendingCoinFlip {
  cfg: MatchConfig;
  mode: 'duel' | 'cup';
  difficulty: AiDifficulty;
  playerWonFlip: boolean;
  aiChosenFirstSeat: Seat;
}

/** AI picks 1st or 2nd when it wins the Q9 coin flip (EX-synergy / heavier curves sometimes prefer 2nd +1 EX!). */
function chooseAiFirstSeat(oppDeck: string[], seed: number): Seat {
  const hasExSynergy = oppDeck.some(id => id === 'GD05-018' || id === 'GD04-018' || id === 'GD04-124');
  let unitCount = 0;
  let lvSum = 0;
  for (const id of oppDeck) {
    const c = CARDS[id];
    if (c && c.type === 'UNIT') {
      unitCount++;
      lvSum += c.level;
    }
  }
  const avgLv = unitCount > 0 ? lvSum / unitCount : 3.5;
  // Return firstSeat: 0 means AI chose 2nd (human goes 1st), 1 means AI chose 1st (human goes 2nd +1 EX)
  if (hasExSynergy || (avgLv >= 4.0 && ((seed >> 2) & 1) === 1)) {
    return 0;
  }
  return 1;
}

export function App() {
  const [screen, setScreen] = useState<Screen>('title');
  const [helpOpen, setHelpOpen] = useState(false);
  const [jukeboxOpen, setJukeboxOpen] = useState(false);

  const [prefs, setPrefs] = useState<UserPrefs>(() => readPrefs());
  const [customDecks, setCustomDecks] = useState<CustomDeck[]>(() => readCustomDecks());
  const [cup, setCup] = useState<CupState | null>(() => readCup());

  const initialSave = readSave();
  const [savedMatch, setSavedMatch] = useState<SavedMatchEnvelope | null>(initialSave.value);
  const [saveError, setSaveError] = useState<string | null>(initialSave.error);
  const [storageError, setStorageError] = useState<string | null>(null);

  const [matchConfig, setMatchConfig] = useState<MatchConfig | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [battleMode, setBattleMode] = useState<'duel' | 'cup'>('duel');
  const [difficulty, setDifficulty] = useState<AiDifficulty>('normal');
  const [aiThinking, setAiThinking] = useState(false);
  const [pendingFlip, setPendingFlip] = useState<PendingCoinFlip | null>(null);
  const [autoBothSeats, setAutoBothSeats] = useState(false);
  const [fastAuto, setFastAuto] = useState(false);

  // Tutorial Dojo: lesson matches are never written to `gf-save`
  const [lessonsDone, setLessonsDone] = useState<string[]>(() => readTutorialProgress());
  const [lessonRun, setLessonRun] = useState<LessonRun | null>(null);
  const lesson = lessonRun ? LESSONS.find(l => l.id === lessonRun.id) ?? null : null;
  const coached = lesson !== null && !lessonRun!.free;

  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef(1);
  const lastAudioSeqRef = useRef(0);

  // Rule 24 fallback: prevent mobile long-press text selection and contextmenu outside inputs
  useEffect(() => {
    const isEditable = (t: EventTarget | null) =>
      t instanceof HTMLInputElement ||
      t instanceof HTMLTextAreaElement ||
      t instanceof HTMLSelectElement ||
      (t instanceof HTMLElement && t.isContentEditable);

    const onSelectStart = (e: Event) => {
      if (!isEditable(e.target)) e.preventDefault();
    };
    const onContextMenu = (e: Event) => {
      if (!isEditable(e.target)) e.preventDefault();
    };
    document.addEventListener('selectstart', onSelectStart);
    document.addEventListener('contextmenu', onContextMenu);
    return () => {
      document.removeEventListener('selectstart', onSelectStart);
      document.removeEventListener('contextmenu', onContextMenu);
    };
  }, []);

  // Initialize AI Web Worker
  useEffect(() => {
    try {
      const w = new Worker(new URL('../ai/worker.ts', import.meta.url), { type: 'module' });
      workerRef.current = w;
      return () => {
        w.terminate();
        workerRef.current = null;
      };
    } catch {
      workerRef.current = null;
    }
  }, []);

  // Apply audio & BGM prefs
  useEffect(() => {
    soundDirector.setMuted(prefs.muted);
    soundDirector.configureBgm(prefs.bgmMode, prefs.bgmTrackId);
    writePrefs(prefs);
  }, [prefs]);

  // URL hook: ?auto&fast&d0=<id>&d1=<id> for Playwright live multi-deck verification (`gotchas.md`)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has('auto')) {
      const d0Id = params.get('d0') ?? DECKS[0].id;
      const d1Id = params.get('d1') ?? DECKS[1].id;
      const d0 = DECKS.find(d => d.id === d0Id) ?? DECKS[0];
      const d1 = DECKS.find(d => d.id === d1Id) ?? DECKS[1];
      const cfg: MatchConfig = {
        seed: Number(params.get('seed') ?? '2026'),
        decks: [expandDeck(d0.entries), expandDeck(d1.entries)],
        deckIds: [d0.id, d1.id],
        deckNames: [d0.name, d1.name],
        firstSeat: 0,
        autoPassActionSteps: true,
      };
      const st = createMatch(cfg);
      setMatchConfig(cfg);
      setGameState(st);
      setBattleMode('duel');
      setDifficulty('normal');
      setAutoBothSeats(true);
      setFastAuto(params.has('fast'));
      setScreen('battle');
    }
  }, []);

  // The board plays each update out in order (attack, block, card notice, impact); sound follows what is on screen
  const stage = useBattleStage(gameState, fastAuto ? 'instant' : prefs.speed, 0);
  const onStage = stage.shown;
  // The coach moves on once the board has shown what just happened, not while it is still playing out
  const [coachStep, setCoachStep] = useState(0);
  if (lessonRun && !stage.behind && coachStep !== lessonRun.step) setCoachStep(lessonRun.step);
  useEffect(() => {
    if (screen !== 'battle' || !onStage) {
      void soundDirector.playMusic('title');
      return;
    }
    if (onStage.winner !== null) {
      void soundDirector.playMusic(onStage.winner === 0 ? 'victory' : 'defeat');
    } else {
      const minShields = Math.min(onStage.players[0].shields.length, onStage.players[1].shields.length);
      void soundDirector.playMusic(minShields <= 2 ? 'tense' : 'battle');
    }

    const fresh = onStage.log.filter(ev => ev.seq > lastAudioSeqRef.current);
    if (fresh.length > 0) {
      lastAudioSeqRef.current = fresh[fresh.length - 1].seq;
      if (!fastAuto) soundDirector.playLogEvents(fresh);
    }
  }, [screen, onStage, fastAuto]);

  // Persist autosave after every accepted action (Rule 22)
  const commitNewState = useCallback(
    (next: GameState, cfg: MatchConfig, mode: 'duel' | 'cup', diff: AiDifficulty) => {
      setGameState(next);
      if (autoBothSeats || lessonRun) return;
      if (next.winner !== null) {
        clearSave();
        setSavedMatch(null);
      } else {
        const env: SavedMatchEnvelope = {
          version: 1,
          savedAt: new Date().toISOString(),
          mode,
          difficulty: diff,
          config: cfg,
          state: next,
        };
        const err = writeSave(env);
        setStorageError(err);
        if (!err) setSavedMatch(env);
      }
    },
    [autoBothSeats, lessonRun]
  );

  const markLessonDone = useCallback((id: string) => {
    setLessonsDone(prev => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      writeTutorialProgress(next);
      return next;
    });
  }, []);

  /** Moves the coach to the next step once the board shows that the current one happened. */
  const commitLessonState = useCallback(
    (next: GameState) => {
      if (!lesson || !lessonRun) return;
      setGameState(next);
      const step = advanceStep(lesson, next, lessonRun.step);
      if (step !== lessonRun.step || lessonRun.nudge) setLessonRun({ ...lessonRun, step, nudge: null });
      if (step >= lesson.steps.length) markLessonDone(lesson.id);
    },
    [lesson, lessonRun, markLessonDone]
  );

  const handleDispatch = useCallback(
    (action: Action) => {
      if (!gameState || !matchConfig) return;
      if (coached && lesson) {
        const step = lesson.steps[lessonRun!.step];
        if (!step || !step.allow(action, gameState)) {
          const text = step ? step.nudge : 'Lesson complete! Choose Keep Playing to carry on from here.';
          setLessonRun(run => run && { ...run, nudge: { text, n: (run.nudge?.n ?? 0) + 1 } });
          return;
        }
        commitLessonState(apply(gameState, action));
        return;
      }
      const next = apply(gameState, action);
      commitNewState(next, matchConfig, battleMode, difficulty);
    },
    [gameState, matchConfig, battleMode, difficulty, commitNewState, coached, lesson, lessonRun, commitLessonState]
  );

  // AI Turn Driver (runs in Web Worker with synchronous fallback; pauses during 3s card spotlight unless AI is completing its own target choice!)
  useEffect(() => {
    if (screen !== 'battle' || !gameState || !matchConfig || gameState.winner !== null || pendingFlip !== null) {
      setAiThinking(false);
      return;
    }
    const acting: Seat = getActingSeat(gameState);
    const shouldAiAct = autoBothSeats || acting === 1;
    if (!shouldAiAct) {
      setAiThinking(false);
      return;
    }

    // Tutorial Dojo: the enemy follows the lesson's script, and waits once the lesson is finished
    if (coached && lesson) {
      setAiThinking(false);
      if (stage.busy || lessonRun!.step >= lesson.steps.length) return;
      const timer = window.setTimeout(() => commitLessonState(apply(gameState, enemyMove(lesson, gameState))), 900);
      return () => window.clearTimeout(timer);
    }

    const aiCompletingTarget = Boolean(gameState.pending && (autoBothSeats || gameState.pending.seat === 1));
    if (stage.busy && !fastAuto && !aiCompletingTarget) {
      setAiThinking(false);
      return;
    }

    setAiThinking(true);
    let cancelled = false;
    const delayMs = fastAuto
      ? 4
      : aiCompletingTarget
        ? 45
        : prefs.speed === 'instant'
          ? 30
          : prefs.speed === 'quick'
            ? 240
            : 420;

    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const w = workerRef.current;
      if (w && !fastAuto) {
        const reqId = reqIdRef.current++;
        const onMsg = (ev: MessageEvent<AiWorkerResponse>) => {
          if (ev.data.reqId !== reqId) return;
          w.removeEventListener('message', onMsg);
          if (cancelled) return;
          const next = apply(gameState, ev.data.action);
          commitNewState(next, matchConfig, battleMode, difficulty);
        };
        w.addEventListener('message', onMsg);
        const req: AiWorkerRequest = { reqId, state: gameState, difficulty };
        w.postMessage(req);
      } else {
        const act = chooseAiAction(gameState, difficulty);
        if (!cancelled) {
          const next = apply(gameState, act);
          commitNewState(next, matchConfig, battleMode, difficulty);
        }
      }
    }, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [screen, gameState, matchConfig, difficulty, battleMode, autoBothSeats, fastAuto, pendingFlip, stage.busy, prefs.speed, commitNewState, coached, lesson, lessonRun, commitLessonState]);

  const startMatch = (
    cfg: MatchConfig,
    mode: 'duel' | 'cup',
    diff: AiDifficulty
  ) => {
    const playerWonFlip = cfg.firstSeat !== undefined ? cfg.firstSeat === 0 : (Math.abs(cfg.seed) % 2) === 0;
    const aiChosenFirstSeat: Seat = cfg.firstSeat ?? chooseAiFirstSeat(cfg.decks[1], cfg.seed);
    const previewState = createMatch({ ...cfg, firstSeat: aiChosenFirstSeat });
    lastAudioSeqRef.current = 0;
    setMatchConfig(cfg);
    setGameState(previewState);
    setBattleMode(mode);
    setDifficulty(diff);
    setAutoBothSeats(false);
    setFastAuto(false);
    setPendingFlip({ cfg, mode, difficulty: diff, playerWonFlip, aiChosenFirstSeat });
    setScreen('battle');
  };

  const handleResolveCoinFlip = (chosenFirstSeat: Seat) => {
    if (!pendingFlip) return;
    const finalCfg: MatchConfig = { ...pendingFlip.cfg, firstSeat: chosenFirstSeat };
    const st = createMatch(finalCfg);
    lastAudioSeqRef.current = 0;
    setMatchConfig(finalCfg);
    setPendingFlip(null);
    commitNewState(st, finalCfg, pendingFlip.mode, pendingFlip.difficulty);
  };

  const startLesson = (id: string) => {
    const l = LESSONS.find(x => x.id === id);
    if (!l) return;
    lastAudioSeqRef.current = 0;
    setMatchConfig(l.config);
    setGameState(l.build());
    setBattleMode('duel');
    setDifficulty('easy');
    setAutoBothSeats(false);
    setFastAuto(false);
    setPendingFlip(null);
    setLessonRun(run => ({ id, step: 0, attempt: (run?.attempt ?? 0) + 1, free: false, nudge: null }));
    setScreen('battle');
  };

  const leaveLesson = () => {
    setLessonRun(null);
    setGameState(null);
    setMatchConfig(null);
    setScreen('dojo');
  };

  const nextLessonId = lesson ? LESSONS[LESSONS.indexOf(lesson) + 1]?.id ?? null : null;

  const handleContinue = () => {
    if (!savedMatch) return;
    lastAudioSeqRef.current = savedMatch.state.log[savedMatch.state.log.length - 1]?.seq ?? 0;
    setMatchConfig(savedMatch.config);
    setGameState(savedMatch.state);
    setBattleMode(savedMatch.mode);
    setDifficulty(savedMatch.difficulty);
    setAutoBothSeats(false);
    setFastAuto(false);
    setPendingFlip(null);
    setScreen('battle');
  };

  const handleDiscardSave = () => {
    clearSave();
    setSavedMatch(null);
    setSaveError(null);
  };

  const handleCupFinishMatch = () => {
    if (!cup || !gameState) {
      setScreen('title');
      return;
    }
    const updated = recordCupResult(cup, gameState.winner === 0);
    setCup(updated);
    writeCup(updated);
    setScreen('cup');
  };

  const handleCopyReplay = () => {
    if (!matchConfig || !gameState) return;
    const trace = makeTrace(matchConfig, gameState);
    navigator.clipboard?.writeText(JSON.stringify(trace)).catch(() => {});
  };

  return (
    <CardZoomProvider>
      {screen === 'title' && (
        <TitleScreen
          savedMatch={savedMatch}
          saveError={saveError}
          hasCup={Boolean(cup && !cup.champion && !cup.eliminated)}
          onContinue={handleContinue}
          onDiscardSave={handleDiscardSave}
          lessonsDone={lessonsDone.length}
          lessonsTotal={LESSON_COUNT}
          onOpenDojo={() => setScreen('dojo')}
          onOpenDuel={() => setScreen('picker')}
          onOpenCup={() => setScreen('cup')}
          onOpenBuilder={() => setScreen('builder')}
          onOpenHelp={() => setHelpOpen(true)}
          onOpenJukebox={() => setJukeboxOpen(true)}
        />
      )}

      {screen === 'dojo' && (
        <TutorialDojoScreen
          done={lessonsDone}
          onBack={() => setScreen('title')}
          onOpen={id => (id === ANATOMY_ID ? setScreen('anatomy') : startLesson(id))}
        />
      )}

      {screen === 'anatomy' && (
        <CardAnatomyLesson
          onBack={() => setScreen('dojo')}
          onFinished={() => markLessonDone(ANATOMY_ID)}
          onNext={() => startLesson(LESSONS[0].id)}
        />
      )}

      {screen === 'picker' && (
        <DeckPicker
          customDecks={customDecks}
          hasActiveSave={Boolean(savedMatch)}
          onBack={() => setScreen('title')}
          onStartDuel={opts =>
            startMatch(
              {
                seed: Date.now() & 0x7fffffff,
                decks: [opts.playerCards, opts.oppCards],
                deckIds: [opts.playerDeckId, opts.oppDeckId],
                deckNames: [opts.playerDeckName, opts.oppDeckName],
                autoPassActionSteps: prefs.autoPassActionSteps,
              },
              'duel',
              opts.difficulty
            )
          }
        />
      )}

      {screen === 'builder' && (
        <DeckBuilder
          customDecks={customDecks}
          onSaveDecks={next => {
            setCustomDecks(next);
            writeCustomDecks(next);
          }}
          onBack={() => setScreen('title')}
        />
      )}

      {screen === 'cup' && (
        <CupBracket
          cup={cup}
          onBack={() => setScreen('title')}
          onStartNewCup={deckId => {
            const d = DECKS.find(x => x.id === deckId) ?? DECKS[0];
            const nextCup = createCup(d.id, d.name, Date.now() & 0x7fffffff);
            setCup(nextCup);
            writeCup(nextCup);
          }}
          onAbandonCup={() => {
            setCup(null);
            writeCup(null);
          }}
          onLaunchRound={() => {
            if (!cup) return;
            const round = cup.rounds[cup.currentRound];
            const pDeck = DECKS.find(d => d.id === cup.playerDeckId) ?? DECKS[0];
            const oDeck = DECKS.find(d => d.id === round.opponentDeckId) ?? DECKS[1];
            startMatch(
              {
                seed: (cup.seed + round.roundIndex * 997) & 0x7fffffff,
                decks: [cup.playerDeckCards ?? expandDeck(pDeck.entries), expandDeck(oDeck.entries)],
                deckIds: [cup.playerDeckId, oDeck.id],
                deckNames: [cup.playerDeckName, oDeck.name],
                autoPassActionSteps: prefs.autoPassActionSteps,
              },
              'cup',
              round.difficulty
            );
          }}
        />
      )}

      {screen === 'battle' && gameState && matchConfig && (
        <BattleArena
          key={lessonRun ? `lesson-${lessonRun.attempt}` : 'match'}
          state={stage.shown ?? gameState}
          humanSeat={0}
          difficulty={difficulty}
          aiThinking={aiThinking}
          muted={prefs.muted}
          speed={fastAuto ? 'instant' : prefs.speed}
          storageError={storageError}
          mode={battleMode}
          stage={stage}
          coinFlip={
            pendingFlip
              ? { playerWonFlip: pendingFlip.playerWonFlip, aiChosenFirstSeat: pendingFlip.aiChosenFirstSeat }
              : null
          }
          onChooseFirstSeat={handleResolveCoinFlip}
          onDispatch={handleDispatch}
          onToggleMute={() => setPrefs(p => ({ ...p, muted: !p.muted }))}
          onCycleSpeed={() =>
            setPrefs(p => ({
              ...p,
              speed: p.speed === 'full' ? 'quick' : p.speed === 'quick' ? 'instant' : 'full',
            }))
          }
          onOpenHelp={() => setHelpOpen(true)}
          onOpenJukebox={() => setJukeboxOpen(true)}
          onExitToMenu={
            lessonRun
              ? leaveLesson
              : () => {
                  setPendingFlip(null);
                  setScreen('title');
                }
          }
          coach={
            coached && lesson ? (
              <LessonCoach
                lesson={lesson}
                step={coachStep}
                nudge={lessonRun!.nudge}
                quiet={stage.behind}
                onExit={leaveLesson}
                onReplay={() => startLesson(lesson.id)}
                onNext={nextLessonId ? () => startLesson(nextLessonId) : leaveLesson}
                isLast={nextLessonId === null}
                onKeepPlaying={gameState.winner === null ? () => setLessonRun(run => run && { ...run, free: true, nudge: null }) : null}
              />
            ) : undefined
          }
          onRematch={() =>
            lessonRun
              ? startLesson(lessonRun.id)
              : startMatch(
              { ...matchConfig, seed: (matchConfig.seed + 137) & 0x7fffffff },
              battleMode,
              difficulty
            )
          }
          onCupContinue={battleMode === 'cup' ? handleCupFinishMatch : undefined}
          onCopyReplay={handleCopyReplay}
        />
      )}

      {helpOpen && <HowToPlayModal onClose={() => setHelpOpen(false)} />}
      {jukeboxOpen && (
        <BgmJukeboxModal
          onClose={() => setJukeboxOpen(false)}
          onModeChange={bgmMode => setPrefs(p => ({ ...p, bgmMode }))}
          onTrackChange={bgmTrackId =>
            setPrefs(p => ({
              ...p,
              bgmTrackId,
              bgmMode: p.bgmMode === 'classic' ? 'blend' : p.bgmMode,
            }))
          }
          onToggleMute={() => setPrefs(p => ({ ...p, muted: !p.muted }))}
        />
      )}
    </CardZoomProvider>
  );
}
