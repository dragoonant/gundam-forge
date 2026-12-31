import React, { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CARDS } from '../data/cards.ts';
import {
  getActingSeat,
  getCardOrTokenMeta,
  getEffectivePlayCost,
  getEffectiveStats,
  getLegalActivates,
  legalActions,
  previewUnitCombat,
  whyNotAttack,
  whyNotPlay,
  type Action,
  type AiDifficulty,
  type GameState,
  type Seat,
  type UnitInPlay,
} from '../engine/index.ts';
import { BattleFxLayer } from './BattleFxLayer.tsx';
import type { PlayNotice, Stage } from './battleBeats.ts';
import { ArenaBackdrop, LeverHandle, PileStack } from './BoardParts.tsx';
import { CardBack } from './CardBack.tsx';
import { CardFace } from './CardFace.tsx';
import { useCardZoom } from './CardZoom.tsx';
import { CoinFlipModal } from './CoinFlipModal.tsx';
import { CombatArrows } from './CombatArrows.tsx';
import { CombatForecastModal } from './CombatForecastModal.tsx';
import { LogMessage } from './LogMessage.tsx';
import { MatchEndFinale, type FinalePhase } from './MatchEndFinale.tsx';
import { PilotCalloutOverlay } from './PilotCalloutOverlay.tsx';
import { getCardArtUrl, getPlaymatArtUrl } from './artManifest.ts';
import { getAttackVideoUrl } from './attackVideos.ts';

interface BattleArenaProps {
  state: GameState;
  humanSeat: Seat;
  difficulty: AiDifficulty;
  aiThinking: boolean;
  muted: boolean;
  speed: 'full' | 'quick' | 'instant';
  storageError: string | null;
  mode: 'duel' | 'cup';
  /** What is being played out on the board right now, and how to move on from it. */
  stage: Stage;
  coinFlip?: { playerWonFlip: boolean; aiChosenFirstSeat: Seat } | null;
  onChooseFirstSeat?: (firstSeat: Seat) => void;
  onDispatch: (action: Action) => void;
  onToggleMute: () => void;
  onCycleSpeed: () => void;
  onOpenHelp: () => void;
  onOpenJukebox?: () => void;
  onExitToMenu: () => void;
  onRematch: () => void;
  onCupContinue?: () => void;
  onCopyReplay: () => void;
  /** Tutorial Dojo strip shown above the board; it also replaces the end-of-match window. */
  coach?: ReactNode;
}

interface DragState {
  cardUid: string;
  cardId: string;
  pointerType: string;
  x: number;
  y: number;
  active: boolean;
  cost: number;
}

interface AttackDragState {
  attackerUid: string;
  attackerCardId: string;
  fromX: number;
  fromY: number;
  x: number;
  y: number;
  hoverLabel: string | null;
  hoverValid: boolean;
}

const NO_NOTICES: PlayNotice[] = [];

const reducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

type PileViewKind = 'my-deck' | 'my-trash' | 'my-exile' | 'opp-trash' | 'opp-exile' | null;

export function BattleArena({
  state,
  humanSeat,
  difficulty,
  aiThinking,
  muted,
  speed,
  storageError,
  mode,
  stage,
  coinFlip = null,
  onChooseFirstSeat,
  onDispatch,
  onToggleMute,
  onCycleSpeed,
  onOpenHelp,
  onOpenJukebox,
  onExitToMenu,
  onRematch,
  onCupContinue,
  onCopyReplay,
  coach,
}: BattleArenaProps) {
  const { clearZoom } = useCardZoom();
  const oppSeat: Seat = humanSeat === 0 ? 1 : 0;
  const me = state.players[humanSeat];
  const opp = state.players[oppSeat];
  const actingSeat = getActingSeat(state);
  const isHumanTurn = state.winner === null && actingSeat === humanSeat && !aiThinking && !stage.behind;

  const actions = useMemo(() => (isHumanTurn ? legalActions(state) : []), [state, isHumanTurn]);

  const [selectedAttackerUid, setSelectedAttackerUid] = useState<string | null>(null);
  const [selectedChoiceIds, setSelectedChoiceIds] = useState<string[]>([]);
  const [hidePromptModal, setHidePromptModal] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [pileView, setPileView] = useState<PileViewKind>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [attackDrag, setAttackDrag] = useState<AttackDragState | null>(null);
  const [scrapConfirm, setScrapConfirm] = useState<{ cardUid: string; cardId: string; scrapUnitUid: string; scrapName: string } | null>(null);
  const [attackPreview, setAttackPreview] = useState<{ attackerUid: string; defenderUid: string } | null>(null);
  const [boardShaking, setBoardShaking] = useState(false);
  const [finaleVisual, setFinaleVisual] = useState<{ phase: FinalePhase; didWin: boolean } | null>(null);
  const handleFinalePhaseChange = useCallback((phase: FinalePhase, didWin: boolean) => {
    setFinaleVisual({ phase, didWin });
  }, []);
  useEffect(() => {
    if (state.winner === null || coach) setFinaleVisual(null);
  }, [state.winner, coach]);
  const suppressNextClickUntilRef = useRef<number>(0);
  const [recentDeployUids, setRecentDeployUids] = useState<Set<string>>(() => new Set());
  const [recentAttackUids, setRecentAttackUids] = useState<Set<string>>(() => new Set());
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const lastAnimSeqRef = useRef(state.log[state.log.length - 1]?.seq ?? 0);
  const shakeTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4500);
  }, []);

  const triggerBoardShake = useCallback(() => {
    if (speed === 'instant') return;
    setBoardShaking(true);
    if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = window.setTimeout(() => setBoardShaking(false), 240);
  }, [speed]);

  // Measure hand tray width dynamically so cards stay separated whenever room exists!

  // Track freshly deployed & attacking units for kinetic card animations (safe independent timers)
  useEffect(() => {
    const newest = state.log[state.log.length - 1]?.seq ?? 0;
    if (newest < lastAnimSeqRef.current) {
      lastAnimSeqRef.current = newest;
      return;
    }
    const fresh = state.log.filter(ev => ev.seq > lastAnimSeqRef.current);
    if (fresh.length === 0) return;
    lastAnimSeqRef.current = fresh[fresh.length - 1].seq;
    if (speed === 'instant') return;

    const deployed: string[] = [];
    const attacked: string[] = [];
    for (const ev of fresh) {
      if ((ev.type === 'UNIT_DEPLOY' || ev.type === 'TOKEN_DEPLOY') && ev.unitUid) {
        deployed.push(ev.unitUid);
      }
      if (ev.type === 'ATTACK_DECLARE') {
        if (ev.unitUid) attacked.push(ev.unitUid);
      }
    }
    if (deployed.length > 0) {
      setRecentDeployUids(prev => {
        const next = new Set(prev);
        for (const id of deployed) next.add(id);
        return next;
      });
      window.setTimeout(() => {
        setRecentDeployUids(prev => {
          const next = new Set(prev);
          for (const id of deployed) next.delete(id);
          return next;
        });
      }, speed === 'quick' ? 380 : 580);
    }
    if (attacked.length > 0) {
      setRecentAttackUids(prev => {
        const next = new Set(prev);
        for (const id of attacked) next.add(id);
        return next;
      });
      window.setTimeout(() => {
        setRecentAttackUids(prev => {
          const next = new Set(prev);
          for (const id of attacked) next.delete(id);
          return next;
        });
      }, speed === 'quick' ? 320 : 480);
    }
  }, [state.log, speed]);

  // Clean up any active window drag listeners on unmount
  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
      if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Lazily prefetch attack videos ONLY for unique units present in this match's two decks
  const matchUnitVideoUrls = useMemo(() => {
    const urls = new Set<string>();
    const addCards = (cards: Array<{ cardId: string }>) => {
      for (const c of cards) {
        const u = getAttackVideoUrl(c.cardId);
        if (u) urls.add(u);
      }
    };
    addCards(me.deck);
    addCards(me.hand);
    addCards(me.units);
    addCards(opp.deck);
    addCards(opp.hand);
    addCards(opp.units);
    return [...urls].sort().join('|');
  }, [me.deck, me.hand, me.units, opp.deck, opp.hand, opp.units]);

  useEffect(() => {
    if (speed === 'instant' || !matchUnitVideoUrls || typeof document === 'undefined') return;
    const links: HTMLLinkElement[] = [];
    const timer = window.setTimeout(() => {
      for (const href of matchUnitVideoUrls.split('|')) {
        if (!href) continue;
        const link = document.createElement('link');
        link.rel = 'prefetch';
        link.as = 'video';
        link.href = href;
        document.head.appendChild(link);
        links.push(link);
      }
    }, 1200);
    return () => {
      window.clearTimeout(timer);
      for (const l of links) l.remove();
    };
  }, [matchUnitVideoUrls, speed]);

  // Auto-clear transient zoom, drag ghost, selections, and hidden-prompt state whenever state/log advances (Rule 32 & Safari stuck-card guard!)
  const pendingId = state.pending?.id ?? null;
  const logLen = state.log.length;
  useEffect(() => {
    clearZoom({ keepPinned: true });
    setDrag(null);
    dragCleanupRef.current?.();
    dragCleanupRef.current = null;
  }, [logLen, clearZoom]);

  useEffect(() => {
    clearZoom({ keepPinned: true });
    setDrag(null);
    setSelectedChoiceIds([]);
    setHidePromptModal(false);
    setSelectedAttackerUid(null);
    setScrapConfirm(null);
    setAttackPreview(null);
    setAttackDrag(null);
  }, [pendingId, state.phase, state.turn, state.activeSeat, clearZoom]);

  // Space, Enter or Escape moves on from an attack or a block, like a click does
  const skippable = stage.beat?.kind === 'attack' || stage.beat?.kind === 'block';
  const { advance } = stage;
  useEffect(() => {
    if (!skippable) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'Enter' && e.key !== 'Escape') return;
      e.preventDefault();
      advance();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [skippable, advance]);

  // Keyboard shortcut: L toggles Log Drawer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'l' || e.key === 'L') setLogOpen(v => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const dispatchSafe = useCallback(
    (action: Action) => {
      clearZoom();
      setSelectedAttackerUid(null);
      setScrapConfirm(null);
      setAttackPreview(null);
      setAttackDrag(null);
      onDispatch(action);
    },
    [clearZoom, onDispatch]
  );

  // Quick legality maps from `legalActions` (never duplicate rules math in UI!)
  const playableHandUids = useMemo(() => {
    const set = new Set<string>();
    for (const a of actions) {
      if (a.type === 'DEPLOY_UNIT' || a.type === 'DEPLOY_BASE' || a.type === 'PAIR_PILOT' || a.type === 'PLAY_COMMAND') {
        set.add(a.cardUid);
      }
    }
    return set;
  }, [actions]);

  const attackTargetsByUnit = useMemo(() => {
    const map = new Map<string, Array<{ kind: 'player' } | { kind: 'unit'; unitUid: string }>>();
    for (const a of actions) {
      if (a.type === 'DECLARE_ATTACK') {
        const list = map.get(a.attackerUid) ?? [];
        list.push(a.target);
        map.set(a.attackerUid, list);
      }
    }
    return map;
  }, [actions]);

  const activatesBySource = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getLegalActivates>>();
    const canActivatePhase =
      state.phase === 'main' || state.phase === 'battle_action' || state.phase === 'end_action';
    if (!isHumanTurn || !canActivatePhase || state.pending) return map;
    for (const opt of getLegalActivates(state, humanSeat)) {
      const list = map.get(opt.sourceUid) ?? [];
      list.push(opt);
      map.set(opt.sourceUid, list);
    }
    return map;
  }, [state, humanSeat, isHumanTurn]);

  // Legal drop capabilities for the currently dragged hand card
  const dragCardDef = drag ? CARDS[drag.cardId] : null;
  const dragCanDeployUnit = Boolean(drag && actions.some(a => a.type === 'DEPLOY_UNIT' && a.cardUid === drag.cardUid));
  const dragCanDeployBase = Boolean(drag && actions.some(a => a.type === 'DEPLOY_BASE' && a.cardUid === drag.cardUid));
  const dragPilotTargets = useMemo(() => {
    const s = new Set<string>();
    if (!drag) return s;
    for (const a of actions) {
      if (a.type === 'PAIR_PILOT' && a.cardUid === drag.cardUid) s.add(a.targetUnitUid);
      if (a.type === 'PLAY_COMMAND' && a.cardUid === drag.cardUid && a.asPilotTargetUid) s.add(a.asPilotTargetUid);
    }
    return s;
  }, [drag, actions]);
  const dragCanPlayCommandEffect = Boolean(
    drag && actions.some(a => a.type === 'PLAY_COMMAND' && a.cardUid === drag.cardUid && !a.asPilotTargetUid)
  );
  const dragUnicornAltTargets = useMemo(() => {
    const s = new Set<string>();
    if (!drag) return s;
    for (const a of actions) {
      if (a.type === 'DEPLOY_UNIT' && a.cardUid === drag.cardUid && a.altSacrificeUid) s.add(a.altSacrificeUid);
    }
    return s;
  }, [drag, actions]);

  // Rule 31: Drag-to-play ONLY from hand; attach window listeners synchronously inside pointerdown!
  const handleHandPointerDown = (e: React.PointerEvent, cardUid: string, cardId: string) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const startX = e.clientX;
    const startY = e.clientY;
    const threshold = e.pointerType === 'mouse' ? 6 : 10;
    const costInfo = getEffectivePlayCost(state, humanSeat, cardId, 'hand');
    let started = false;

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('blur', onCancel);
      window.removeEventListener('keydown', onEsc);
      if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
    };

    const onEsc = (ke: KeyboardEvent) => {
      if (ke.key === 'Escape') onCancel();
    };

    const onMove = (me: PointerEvent) => {
      const dist = Math.hypot(me.clientX - startX, me.clientY - startY);
      if (!started && dist >= threshold) {
        if (!playableHandUids.has(cardUid)) {
          const why = whyNotPlay(state, humanSeat, cardUid) ?? 'Cannot play this card right now.';
          showToast(why);
          cleanup();
          return;
        }
        started = true;
        clearZoom();
        setDrag({
          cardUid,
          cardId,
          pointerType: e.pointerType,
          x: me.clientX,
          y: me.clientY,
          active: true,
          cost: costInfo.cost,
        });
      } else if (started) {
        setDrag(prev => (prev ? { ...prev, x: me.clientX, y: me.clientY } : null));
      }
    };

    const onUp = (ue: PointerEvent) => {
      cleanup();
      if (!started) {
        // Click/tap without dragging NEVER plays the card (Rule 31!)
        const why = whyNotPlay(state, humanSeat, cardUid);
        showToast(why ?? 'Drag card onto the battlefield to play it.');
        return;
      }
      setDrag(null);
      const el = document.elementFromPoint(ue.clientX, ue.clientY);
      if (!el) return;
      // Dropping back over the hand cancels cleanly
      if (el.closest('[data-drop-zone="hand"]')) return;

      const unitEl = el.closest('[data-friendly-unit-uid]') as HTMLElement | null;
      const unitUid = unitEl?.getAttribute('data-friendly-unit-uid');
      const slotEl = el.closest('[data-drop-slot]') as HTMLElement | null;
      const slotIdx = slotEl ? Number(slotEl.getAttribute('data-drop-slot')) : undefined;
      const baseEl = el.closest('[data-drop-zone="base"]');
      const boardEl = el.closest('[data-drop-zone="battlefield"]');

      // 1. Pilot or Command-as-Pilot dropped onto legal unpaired Unit
      if (unitUid) {
        const pairAct = actions.find(a => a.type === 'PAIR_PILOT' && a.cardUid === cardUid && a.targetUnitUid === unitUid);
        if (pairAct) {
          dispatchSafe(pairAct);
          return;
        }
        const cmdPilotAct = actions.find(
          a => a.type === 'PLAY_COMMAND' && a.cardUid === cardUid && a.asPilotTargetUid === unitUid
        );
        if (cmdPilotAct) {
          dispatchSafe(cmdPilotAct);
          return;
        }
        // Unicorn Destroy Mode alt sacrifice
        const altAct = actions.find(
          a => a.type === 'DEPLOY_UNIT' && a.cardUid === cardUid && a.altSacrificeUid === unitUid
        );
        if (altAct) {
          dispatchSafe(altAct);
          return;
        }
        // Full 6-Unit board: dropping Unit onto own Unit triggers SCRAP & DEPLOY confirm (Rule 31 & 33)
        const scrapAct = actions.find(
          a => a.type === 'DEPLOY_UNIT' && a.cardUid === cardUid && a.scrapUnitUid === unitUid
        );
        if (scrapAct) {
          const targetUnit = me.units.find(u => u.uid === unitUid);
          setScrapConfirm({
            cardUid,
            cardId,
            scrapUnitUid: unitUid,
            scrapName: targetUnit ? getCardOrTokenMeta(targetUnit.cardId).name : 'Unit',
          });
          return;
        }
      }

      // 2. Base dropped onto Base pedestal or Battlefield
      if (baseEl || boardEl) {
        const baseAct = actions.find(a => a.type === 'DEPLOY_BASE' && a.cardUid === cardUid);
        if (baseAct) {
          dispatchSafe(baseAct);
          return;
        }
      }

      // 3. Unit dropped onto open Battle Area slot or Battlefield
      if (slotEl || boardEl) {
        const unitAct = actions.find(
          (a): a is Extract<Action, { type: 'DEPLOY_UNIT' }> =>
            a.type === 'DEPLOY_UNIT' && a.cardUid === cardUid && !a.scrapUnitUid && !a.altSacrificeUid
        );
        if (unitAct) {
          dispatchSafe({ ...unitAct, slotIndex: slotIdx });
          return;
        }
      }

      // 4. Command dropped onto Battlefield
      if (boardEl || slotEl || baseEl) {
        const cmdAct = actions.find(a => a.type === 'PLAY_COMMAND' && a.cardUid === cardUid && !a.asPilotTargetUid);
        if (cmdAct) {
          dispatchSafe(cmdAct);
          return;
        }
      }

      showToast('Drop onto a highlighted legal zone to play this card.');
    };

    const onCancel = () => {
      cleanup();
      setDrag(null);
      clearZoom();
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('blur', onCancel);
    window.addEventListener('keydown', onEsc);
  };

  // Direct drag from a friendly mecha to attack an enemy mecha (opens Combat Forecast) or Enemy Base/Shields!
  const handleUnitAttackPointerDown = (e: React.PointerEvent, u: UnitInPlay) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (!isHumanTurn || state.phase !== 'main' || state.pending || isBoardTargetMode || isBoardBlockMode) return;
    const legalTargets = attackTargetsByUnit.get(u.uid) ?? [];
    if (legalTargets.length === 0) return;

    const legalUnitUids = new Set(
      legalTargets.filter((t): t is { kind: 'unit'; unitUid: string } => t.kind === 'unit').map(t => t.unitUid)
    );
    const legalPlayer = legalTargets.some(t => t.kind === 'player');

    const slotEl = e.currentTarget as HTMLElement;
    const rect = slotEl.getBoundingClientRect();
    const fromX = rect.left + rect.width / 2;
    const fromY = rect.top + rect.height / 2;
    const startX = e.clientX;
    const startY = e.clientY;
    const threshold = e.pointerType === 'mouse' ? 6 : 10;
    let started = false;

    const inspectHover = (cx: number, cy: number): { label: string | null; valid: boolean } => {
      const el = document.elementFromPoint(cx, cy);
      if (!el) return { label: null, valid: false };
      const enemyEl = el.closest('[data-enemy-unit-uid]') as HTMLElement | null;
      const eid = enemyEl?.getAttribute('data-enemy-unit-uid');
      if (eid && legalUnitUids.has(eid)) {
        const eu = opp.units.find(x => x.uid === eid);
        const name = eu ? getCardOrTokenMeta(eu.cardId).name : 'Enemy Unit';
        return { label: `ATTACK: ${name}`, valid: true };
      }
      const playerZone = el.closest('[data-attack-zone="enemy-player"]');
      if (playerZone && legalPlayer) {
        return { label: opp.base ? 'STRIKE: ENEMY BASE' : 'STRIKE: ENEMY SHIELDS', valid: true };
      }
      return { label: null, valid: false };
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('blur', onCancel);
      window.removeEventListener('keydown', onEsc);
      if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
    };

    const onEsc = (ke: KeyboardEvent) => {
      if (ke.key === 'Escape') onCancel();
    };

    const onMove = (me: PointerEvent) => {
      const dist = Math.hypot(me.clientX - startX, me.clientY - startY);
      if (!started && dist >= threshold) {
        started = true;
        clearZoom();
        setSelectedAttackerUid(u.uid);
        const hov = inspectHover(me.clientX, me.clientY);
        setAttackDrag({
          attackerUid: u.uid,
          attackerCardId: u.cardId,
          fromX,
          fromY,
          x: me.clientX,
          y: me.clientY,
          hoverLabel: hov.label,
          hoverValid: hov.valid,
        });
      } else if (started) {
        const hov = inspectHover(me.clientX, me.clientY);
        setAttackDrag(prev =>
          prev
            ? {
                ...prev,
                x: me.clientX,
                y: me.clientY,
                hoverLabel: hov.label,
                hoverValid: hov.valid,
              }
            : null
        );
      }
    };

    const onUp = (ue: PointerEvent) => {
      cleanup();
      if (!started) return; // Quick click falls through cleanly to normal onClick toggle
      suppressNextClickUntilRef.current = Date.now() + 260;
      setAttackDrag(null);
      const el = document.elementFromPoint(ue.clientX, ue.clientY);
      if (!el) return;

      const enemyEl = el.closest('[data-enemy-unit-uid]') as HTMLElement | null;
      const eid = enemyEl?.getAttribute('data-enemy-unit-uid');
      if (eid && legalUnitUids.has(eid)) {
        clearZoom();
        setAttackPreview({ attackerUid: u.uid, defenderUid: eid });
        return;
      }

      const playerZone = el.closest('[data-attack-zone="enemy-player"]');
      if (playerZone && legalPlayer) {
        dispatchSafe({ type: 'DECLARE_ATTACK', attackerUid: u.uid, target: { kind: 'player' } });
        return;
      }

      setSelectedAttackerUid(null);
    };

    const onCancel = () => {
      cleanup();
      setAttackDrag(null);
      clearZoom();
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('blur', onCancel);
    window.addEventListener('keydown', onEsc);
  };

  // Arrange 6 slots for each side cleanly
  const buildSlots = (units: UnitInPlay[]): (UnitInPlay | null)[] => {
    const slots: (UnitInPlay | null)[] = [null, null, null, null, null, null];
    for (const u of units) {
      if (u.slotIndex >= 0 && u.slotIndex < 6 && !slots[u.slotIndex]) {
        slots[u.slotIndex] = u;
      } else {
        const free = slots.findIndex(x => x === null);
        if (free >= 0) slots[free] = u;
      }
    }
    return slots;
  };

  const oppSlots = buildSlots(opp.units);
  const mySlots = buildSlots(me.units);

  const activeAttackerUid = attackDrag?.attackerUid ?? selectedAttackerUid;
  const selectedTargets = activeAttackerUid ? attackTargetsByUnit.get(activeAttackerUid) ?? [] : [];
  const canAttackOppPlayer = selectedTargets.some(t => t.kind === 'player');
  const targetableEnemyUids = new Set(
    selectedTargets.filter((t): t is { kind: 'unit'; unitUid: string } => t.kind === 'unit').map(t => t.unitUid)
  );

  // Direct On-Board Mecha Picking (Option A): skip dialog box when ALL legal targets are visible on the battlefield!
  const isBoardTargetMode = Boolean(
    isHumanTurn &&
      state.pending &&
      state.pending.kind === 'SELECT_TARGET' &&
      state.pending.options.length > 0 &&
      state.pending.options.every(
        o => Boolean(o.unitUid) && o.seat !== undefined && state.players[o.seat].units.some(u => u.uid === o.unitUid)
      )
  );
  const legalBlockerUids = useMemo(() => {
    const s = new Set<string>();
    if (!isHumanTurn || state.phase !== 'battle_block') return s;
    for (const a of actions) {
      if (a.type === 'DECLARE_BLOCK' && a.blockerUid !== null) s.add(a.blockerUid);
    }
    return s;
  }, [isHumanTurn, state.phase, actions]);
  const isBoardBlockMode = Boolean(isHumanTurn && state.phase === 'battle_block' && state.battle && legalBlockerUids.size > 0);
  const boardPickOptionByUnitUid = useMemo(() => {
    const m = new Map<string, { id: string; label: string }>();
    if (isBoardTargetMode && state.pending) {
      for (const opt of state.pending.options) {
        if (opt.unitUid) m.set(opt.unitUid, { id: opt.id, label: opt.label });
      }
    }
    return m;
  }, [isBoardTargetMode, state.pending]);

  const canConfirmBoardTarget = Boolean(
    isBoardTargetMode &&
      state.pending &&
      selectedChoiceIds.length >= state.pending.min &&
      selectedChoiceIds.length <= state.pending.max &&
      (state.pending.allowedCounts === undefined || state.pending.allowedCounts.includes(selectedChoiceIds.length))
  );

  // Option A on-board click handler: 1st click selects; for 1-target or Block Step, 2nd click on same mecha confirms immediately!
  const handleBoardUnitPick = (unitUid: string) => {
    if (isBoardBlockMode) {
      if (!legalBlockerUids.has(unitUid)) return;
      if (selectedChoiceIds[0] === unitUid) {
        dispatchSafe({ type: 'DECLARE_BLOCK', blockerUid: unitUid });
      } else {
        setSelectedChoiceIds([unitUid]);
      }
      return;
    }
    if (!isBoardTargetMode || !state.pending) return;
    const opt = boardPickOptionByUnitUid.get(unitUid);
    if (!opt) return;
    const isSingle = state.pending.max === 1;
    if (isSingle) {
      if (selectedChoiceIds[0] === opt.id) {
        dispatchSafe({ type: 'ANSWER_CHOICE', choiceIds: [opt.id] });
      } else {
        setSelectedChoiceIds([opt.id]);
      }
      return;
    }
    setSelectedChoiceIds(prev => {
      if (prev.includes(opt.id)) return prev.filter(x => x !== opt.id);
      if (prev.length >= state.pending!.max) return prev;
      return [...prev, opt.id];
    });
  };

  // Resource pulsing preview while dragging
  const pulsingResourceCount = drag?.active ? drag.cost : 0;
  const activeRegularIndices: number[] = [];
  const activeExIndices: number[] = [];
  me.resources.forEach((r, i) => {
    if (!r.rested) {
      if (r.isEx) activeExIndices.push(i);
      else activeRegularIndices.push(i);
    }
  });
  const pulsedResSet = new Set<number>([...activeRegularIndices, ...activeExIndices].slice(0, pulsingResourceCount));

  const playmatUrl = getPlaymatArtUrl();
  const recentLog = state.log.slice(-2);

  // Determine pile viewer contents (Rule 30 & 33)
  const pileCards = useMemo(() => {
    if (!pileView) return null;
    if (pileView === 'my-deck') {
      // Sorted by cardId so draw order stays hidden!
      const counts = new Map<string, number>();
      for (const c of me.deck) counts.set(c.cardId, (counts.get(c.cardId) ?? 0) + 1);
      return {
        title: `Your Remaining Deck (${me.deck.length} cards, sorted)`,
        items: [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([cardId, count]) => ({ cardId, count })),
      };
    }
    const list =
      pileView === 'my-trash'
        ? me.trash
        : pileView === 'my-exile'
          ? me.exile
          : pileView === 'opp-trash'
            ? opp.trash
            : opp.exile;
    const labels: Record<Exclude<PileViewKind, null>, string> = {
      'my-deck': 'Your Deck',
      'my-trash': `Your Trash (${me.trash.length})`,
      'my-exile': `Your Exile (${me.exile.length})`,
      'opp-trash': `Opponent Trash (${opp.trash.length})`,
      'opp-exile': `Opponent Exile (${opp.exile.length})`,
    };
    return {
      title: labels[pileView],
      items: list.map(c => ({ cardId: c.cardId, uid: c.uid, count: 1 })),
    };
  }, [pileView, me.deck, me.trash, me.exile, opp.trash, opp.exile]);

  // The attack on stage: its video takes over the board, and everything not in the fight steps back
  const attackEvent = stage.beat?.kind === 'attack' ? state.log[state.log.length - 1] : null;
  const cutInUrl = attackEvent?.cardId && !reducedMotion() ? getAttackVideoUrl(attackEvent.cardId) : null;
  const [brokenVideo, setBrokenVideo] = useState<string | null>(null);
  const cutIn =
    attackEvent?.cardId && cutInUrl && cutInUrl !== brokenVideo
      ? {
          url: cutInUrl,
          cardId: attackEvent.cardId,
          target: attackEvent.targetCardId ? getCardOrTokenMeta(attackEvent.targetCardId).name : 'Shields',
          seq: attackEvent.seq,
          isFriendly: attackEvent.seat === humanSeat,
        }
      : null;
  const strikesWall = state.battle?.target.kind === 'player' ? state.battle.defenderSeat : null;

  const canPassAction = isHumanTurn && actions.some(a => a.type === 'PASS_ACTION_STEP');
  const canEndMain = isHumanTurn && actions.some(a => a.type === 'END_MAIN_PHASE');
  const noMainMovesLeft =
    canEndMain &&
    actions.every(a => a.type === 'END_MAIN_PHASE');

  const phaseLabel =
    state.phase === 'mulligan'
      ? 'MULLIGAN'
      : state.phase === 'main'
        ? 'MAIN PHASE'
        : state.phase === 'battle_block'
          ? 'BLOCK STEP'
          : state.phase === 'battle_action'
            ? 'COMBAT ACTION'
            : state.phase === 'end_action'
              ? 'END ACTION'
              : 'MATCH OVER';

  const finaleArenaClass =
    finaleVisual?.phase === 'climax'
      ? finaleVisual.didWin
        ? 'is-finale-climax is-finale-win'
        : 'is-finale-climax is-finale-loss'
      : finaleVisual && !finaleVisual.didWin && finaleVisual.phase === 'summary'
        ? 'is-finale-loss-dim'
        : '';

  return (
    <div
      className={`gf-arena ${boardShaking ? 'is-board-shaking' : ''} ${coach ? 'has-coach' : ''} ${cutIn ? 'is-cinema' : ''} ${finaleArenaClass}`}
      data-beat={stage.beat?.kind ?? 'none'}
      data-testid="battle-arena"
    >
      <ArenaBackdrop playmatUrl={playmatUrl} myBaseId={me.base?.cardId ?? null} oppBaseId={opp.base?.cardId ?? null} />

      {/* ATTACK CUT-IN VIDEO: fills the arena while the rest of the board steps back (see .is-cinema) */}
      {cutIn && (
        <div
          key={cutIn.seq}
          className={`gf-attack-bg-stage ${cutIn.isFriendly ? 'is-friendly' : 'is-enemy'} ${speed === 'quick' ? 'is-quick' : ''}`}
          data-testid="attack-cutin-bg"
          data-card-id={cutIn.cardId}
          aria-hidden="true"
        >
          <video
            className="gf-attack-bg-video"
            src={cutIn.url}
            autoPlay
            muted
            playsInline
            preload="auto"
            onError={() => setBrokenVideo(cutIn.url)}
          />
          <div className="gf-attack-bg-vignette" />
        </div>
      )}
      {cutIn && (
        <div className={`gf-attack-caption ${cutIn.isFriendly ? 'is-friendly' : 'is-enemy'}`} data-testid="attack-caption">
          <span className="gf-attack-bg-kicker">{cutIn.isFriendly ? 'YOUR ATTACK' : 'ENEMY ATTACK'}</span>
          <span className="gf-attack-bg-unit">{getCardOrTokenMeta(cutIn.cardId).name}</span>
          <span className="gf-attack-caption-arrow" aria-label="attacks" />
          <span className="gf-attack-bg-unit">{cutIn.target}</span>
          <span className="gf-attack-caption-skip">CLICK TO SKIP</span>
        </div>
      )}
      {(stage.beat?.kind === 'attack' || stage.beat?.kind === 'block') && (
        <div className="gf-beat-skip" data-testid="beat-skip" onPointerDown={stage.advance} />
      )}
      {/* TOP BAR: Opponent Telemetry, Card Backs & Controls */}
      {coach}

      <header className="gf-topbar" data-geo="topbar">
        <div className="gf-topbar-left">
          <div className="gf-turn-pill">
            <span>TURN {state.turn}</span>
            <span className="gf-phase-tag">{phaseLabel}</span>
            <span className={state.activeSeat === humanSeat ? 'gf-active-you' : 'gf-active-ai'}>
              {state.activeSeat === humanSeat ? 'YOUR TURN' : `AI (${difficulty.toUpperCase()})`}
            </span>
          </div>
          <div className="gf-opp-identity">
            <span className="gf-opp-name">{opp.deckName}</span>
          </div>
        </div>

        {/* Opponent Hand Card Backs (Rule 30: unmistakable mecha card backs, countable at a glance) */}
        <div className="gf-opp-hand" data-board-zone={`hand-${oppSeat}`} aria-label={`Opponent hand: ${opp.hand.length} cards`}>
          <span className="gf-opp-hand-label">FOE HAND</span>
          <div className="gf-opp-hand-fan">
            {Array.from({ length: Math.min(opp.hand.length, 10) }).map((_, i) => (
              <CardBack key={i} size="sm" className="gf-opp-card-back" />
            ))}
          </div>
          <span className="gf-opp-hand-count">{opp.hand.length}</span>
        </div>

        <div className="gf-topbar-right">
          <button className="gf-hud-btn" onClick={() => setLogOpen(v => !v)}>
            LOG ({state.log.length})
          </button>
          <button className="gf-hud-btn" onClick={onCycleSpeed}>
            SPD: {speed.toUpperCase()}
          </button>
          <button className="gf-hud-btn" onClick={onToggleMute}>
            {muted ? 'MUTED' : 'SFX ON'}
          </button>
          {onOpenJukebox && (
            <button className="gf-hud-btn gf-hud-bgm" data-testid="bgm-jukebox-btn" onClick={onOpenJukebox}>
              BGM
            </button>
          )}
          <button className="gf-hud-btn" onClick={onOpenHelp}>
            RULES
          </button>
          <button className="gf-hud-btn gf-hud-danger" onClick={onExitToMenu}>
            MENU
          </button>
        </div>
      </header>

      {storageError && <div className="gf-storage-warn">{storageError}</div>}

      {/* MAIN 3-COLUMN BATTLEFIELD */}
      <main
        className={`gf-board-grid ${dragCanPlayCommandEffect ? 'is-cmd-drop-ready' : ''}`}
        data-drop-zone="battlefield"
      >
        {/* Inside the board, so the question on the mid-line can sit above it */}
        <CombatArrows state={state} humanSeat={humanSeat} />

        {/* LEFT COLUMN: Shield Racks & Base Pedestals */}
        <aside className="gf-col-left">
          {/* Opponent Shields & Base */}
          <div
            data-board-zone={`shields-${oppSeat}`}
            data-attack-zone="enemy-player"
            data-geo="opp-shields"
            className={`gf-shield-zone gf-opp-shield-zone ${strikesWall === oppSeat ? 'is-struck' : ''} ${canAttackOppPlayer ? 'is-attack-target' : ''}`}
            onClick={() => {
              if (selectedAttackerUid && canAttackOppPlayer) {
                dispatchSafe({ type: 'DECLARE_ATTACK', attackerUid: selectedAttackerUid, target: { kind: 'player' } });
              }
            }}
          >
            <div className="gf-zone-label">
              ENEMY SHIELDS <strong>{opp.shields.length}</strong>
              {canAttackOppPlayer && <span className="gf-strike-tag">STRIKE!</span>}
            </div>
            <div className="gf-shield-rack">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className={`gf-shield-cell ${i < opp.shields.length ? 'is-intact' : 'is-broken'}`} />
              ))}
            </div>
            <div className="gf-base-slot" data-board-zone={`base-${oppSeat}`}>
              {opp.base ? (
                <div className="gf-base-pad">
                  <CardFace
                    cardId={opp.base.cardId}
                    size="slot"
                    rested={opp.base.rested}
                    damage={opp.base.damage}
                    badgeText={
                      opp.base.cardId === 'EX-BASE'
                        ? `EX ${Math.max(0, 3 - opp.base.damage)}/3`
                        : `${Math.max(0, getCardOrTokenMeta(opp.base.cardId).hp - opp.base.damage)} HP`
                    }
                  />
                </div>
              ) : (
                <div className="gf-base-empty">NO BASE</div>
              )}
            </div>
          </div>

          <div className="gf-vs-divider">
            <span>VS</span>
          </div>

          {/* Player Shields & Base */}
          <div
            data-board-zone={`shields-${humanSeat}`}
            data-geo="my-shields"
            className={`gf-shield-zone gf-my-shield-zone ${strikesWall === humanSeat ? 'is-struck' : ''} ${dragCanDeployBase ? 'is-drop-ready' : ''}`}
            data-drop-zone="base"
          >
            <div className="gf-base-slot" data-board-zone={`base-${humanSeat}`}>
              {me.base ? (
                <div className="gf-base-pad">
                  <CardFace
                    cardId={me.base.cardId}
                    size="slot"
                    rested={me.base.rested}
                    damage={me.base.damage}
                    badgeText={
                      me.base.cardId === 'EX-BASE'
                        ? `EX ${Math.max(0, 3 - me.base.damage)}/3`
                        : `${Math.max(0, getCardOrTokenMeta(me.base.cardId).hp - me.base.damage)} HP`
                    }
                  />
                  {(activatesBySource.get(me.base.uid) ?? []).map(act => (
                    <button
                      key={act.abilityKey}
                      className="gf-inline-act-btn"
                      onClick={() =>
                        dispatchSafe({ type: 'ACTIVATE_ABILITY', sourceUid: act.sourceUid, abilityKey: act.abilityKey })
                      }
                    >
                      {act.label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="gf-base-empty">{dragCanDeployBase ? 'DROP BASE HERE' : 'NO BASE'}</div>
              )}
            </div>
            <div className="gf-shield-rack">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className={`gf-shield-cell ${i < me.shields.length ? 'is-intact' : 'is-broken'}`} />
              ))}
            </div>
            <div className="gf-zone-label">
              YOUR SHIELDS <strong>{me.shields.length}</strong>
            </div>
          </div>
        </aside>

        {/* CENTER COLUMN: 6-Slot Enemy Battle Row & 6-Slot Player Battle Row */}
        <section className="gf-col-center">
          {/* Opponent Units */}
          <div className="gf-unit-row gf-opp-row" data-geo="opp-units">
            {oppSlots.map((u, slotIdx) => {
              if (!u) {
                return (
                  <div
                    key={`opp-empty-${slotIdx}`}
                    data-board-slot={`s${oppSeat}-${slotIdx}`}
                    className="gf-unit-slot is-empty"
                  >
                    <span className="gf-slot-num">E{slotIdx + 1}</span>
                  </div>
                );
              }
              const stats = getEffectiveStats(state, oppSeat, u);
              const isAttackTarget = !isBoardTargetMode && !isBoardBlockMode && targetableEnemyUids.has(u.uid);
              const boardPickOpt = isBoardTargetMode ? boardPickOptionByUnitUid.get(u.uid) : undefined;
              const isBoardPickable = Boolean(boardPickOpt);
              const isBoardPicked = Boolean(boardPickOpt && selectedChoiceIds.includes(boardPickOpt.id));
              const isFighting = state.battle?.attackerUid === u.uid || (state.battle?.target.kind === 'unit' && state.battle.target.unitUid === u.uid);
              const isBoardDimmed = !isFighting && ((isBoardTargetMode || isBoardBlockMode) && !isBoardPickable);
              const isBattling =
                state.battle &&
                (state.battle.attackerUid === u.uid ||
                  (state.battle.target.kind === 'unit' && state.battle.target.unitUid === u.uid));
              const isJustDeployed = recentDeployUids.has(u.uid);
              const isLunging = recentAttackUids.has(u.uid);
              return (
                <div
                  key={u.uid}
                  data-board-slot={`s${oppSeat}-${slotIdx}`}
                  data-enemy-unit-uid={u.uid}
                  className={[
                    'gf-unit-slot',
                    isAttackTarget ? 'is-attack-target' : '',
                    isBoardPickable ? 'is-board-pickable' : '',
                    isBoardPicked ? 'is-board-picked' : '',
                    isBoardDimmed ? 'is-board-dimmed' : '',
                    isBattling ? 'is-battling-opp' : '',
                    isJustDeployed ? 'is-just-deployed' : '',
                    isLunging ? 'is-lunging-down' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => {
                    if (isBoardTargetMode) {
                      if (isBoardPickable) handleBoardUnitPick(u.uid);
                      return;
                    }
                    if (selectedAttackerUid && isAttackTarget) {
                      clearZoom();
                      setAttackPreview({ attackerUid: selectedAttackerUid, defenderUid: u.uid });
                    }
                  }}
                >
                  <CardFace
                    cardId={u.cardId}
                    size="slot"
                    unitStats={stats}
                    pilotCardId={u.pilot?.cardId ?? null}
                    rested={u.rested}
                    damage={u.damage}
                    selected={isBoardPicked}
                    targetable={isAttackTarget || isBoardPickable}
                    dimmed={isBoardDimmed}
                  />
                  {isAttackTarget && <div className="gf-target-badge">ATTACK</div>}
                  {isBoardPickable && (
                    <div className={`gf-pick-badge ${isBoardPicked ? 'is-picked' : ''}`}>
                      {isBoardPicked ? (state.pending?.max === 1 ? 'SELECTED ✓' : 'PICKED ✓') : 'PICK'}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Mid-line Tactical Status Strip (On-Board Targeting Bar, Attack Helper, or Rolling Feed) */}
          <div data-board-zone="midline" data-geo="midline" className={`gf-midline ${isBoardTargetMode || isBoardBlockMode ? 'is-board-prompt' : ''}`}>
            {isBoardBlockMode && state.battle ? (
              <div className="gf-board-target-bar" data-testid="board-target-bar">
                <span className="gf-board-prompt-kicker">BLOCK STEP</span>
                <span className="gf-board-prompt-text">
                  {selectedChoiceIds[0]
                    ? `Selected ${getCardOrTokenMeta(me.units.find(u => u.uid === selectedChoiceIds[0])?.cardId ?? '').name} — click again or Confirm to block!`
                    : 'Click a highlighted Blocker on your board to intercept, or Let Attack Through.'}
                </span>
                <div className="gf-board-prompt-btns">
                  <button
                    className="gf-cta-sm gf-cta-gold"
                    data-testid="board-target-confirm"
                    disabled={selectedChoiceIds.length === 0}
                    onClick={() => dispatchSafe({ type: 'DECLARE_BLOCK', blockerUid: selectedChoiceIds[0] })}
                  >
                    {selectedChoiceIds[0]
                      ? `Block (${getCardOrTokenMeta(me.units.find(u => u.uid === selectedChoiceIds[0])?.cardId ?? '').name})`
                      : 'Select Blocker'}
                  </button>
                  <button
                    className="gf-cta-sm"
                    data-testid="board-block-pass"
                    onClick={() => dispatchSafe({ type: 'DECLARE_BLOCK', blockerUid: null })}
                  >
                    Let Attack Through
                  </button>
                </div>
              </div>
            ) : isBoardTargetMode && state.pending ? (
              <div className="gf-board-target-bar" data-testid="board-target-bar">
                {state.pending.sourceCardId && getCardArtUrl(state.pending.sourceCardId) && (
                  <img
                    className="gf-board-prompt-thumb"
                    src={getCardArtUrl(state.pending.sourceCardId)!}
                    alt=""
                    draggable={false}
                  />
                )}
                <span className="gf-board-prompt-text">
                  {(() => {
                    const srcName = state.pending.sourceCardId ? CARDS[state.pending.sourceCardId]?.name ?? 'TARGET' : null;
                    const alreadyPrefixed = Boolean(srcName && state.pending.prompt.startsWith(srcName));
                    return (
                      <>
                        {srcName && !alreadyPrefixed && <strong>{srcName}: </strong>}
                        {state.pending.prompt}{' '}
                      </>
                    );
                  })()}
                  {state.pending.max === 1 && selectedChoiceIds.length === 1 && (
                    <em className="gf-board-prompt-hint">(Click again or Confirm)</em>
                  )}
                </span>
                <div className="gf-board-prompt-btns">
                  <button
                    className="gf-cta-sm gf-cta-gold"
                    data-testid="board-target-confirm"
                    disabled={!canConfirmBoardTarget}
                    onClick={() => dispatchSafe({ type: 'ANSWER_CHOICE', choiceIds: selectedChoiceIds })}
                  >
                    {selectedChoiceIds.length > 0
                      ? `Confirm (${selectedChoiceIds
                          .map(id => state.pending!.options.find(o => o.id === id)?.label ?? id)
                          .join(', ')})`
                      : state.pending.min === 0
                        ? 'Skip / Decline'
                        : `Pick ${state.pending.min}${state.pending.max > state.pending.min ? `–${state.pending.max}` : ''} on Board`}
                  </button>
                  {state.pending.min === 0 && selectedChoiceIds.length > 0 && (
                    <button
                      className="gf-cta-sm"
                      onClick={() => dispatchSafe({ type: 'ANSWER_CHOICE', choiceIds: [] })}
                    >
                      Skip
                    </button>
                  )}
                </div>
              </div>
            ) : selectedAttackerUid ? (
              <div className="gf-attack-bar">
                <span>
                  Targeting with{' '}
                  <strong>
                    {getCardOrTokenMeta(me.units.find(u => u.uid === selectedAttackerUid)?.cardId ?? 'ST01-001').name}
                  </strong>
                  :
                </span>
                {canAttackOppPlayer && (
                  <button
                    className="gf-cta-sm gf-cta-red"
                    onClick={() =>
                      dispatchSafe({ type: 'DECLARE_ATTACK', attackerUid: selectedAttackerUid, target: { kind: 'player' } })
                    }
                  >
                    Attack Enemy Player ({opp.base ? 'Base' : `${opp.shields.length} Shields`})
                  </button>
                )}
                {[...targetableEnemyUids].map(eid => {
                  const eu = opp.units.find(x => x.uid === eid);
                  if (!eu) return null;
                  const es = getEffectiveStats(state, oppSeat, eu);
                  return (
                    <button
                      key={eid}
                      className="gf-cta-sm gf-cta-amber"
                      onClick={() => {
                        clearZoom();
                        setAttackPreview({ attackerUid: selectedAttackerUid, defenderUid: eid });
                      }}
                    >
                      Attack {es.name} ({es.ap}/{es.currentHp})
                    </button>
                  );
                })}
                <button className="gf-cta-sm" onClick={() => setSelectedAttackerUid(null)}>
                  Cancel
                </button>
              </div>
            ) : (
              <div className="gf-feed-strip">
                {aiThinking ? (
                  <span className="gf-ai-pulse">AI PILOT CALCULATING MOVE...</span>
                ) : (
                  <span>{recentLog[recentLog.length - 1]?.message ?? 'Ready for sortie.'}</span>
                )}
              </div>
            )}
          </div>

          {/* Player Units (6 drop slots) */}
          <div className="gf-unit-row gf-my-row" data-geo="my-units">
            {mySlots.map((u, slotIdx) => {
              if (!u) {
                const isDropSlot = dragCanDeployUnit && me.units.length < 6;
                return (
                  <div
                    key={`my-empty-${slotIdx}`}
                    data-drop-slot={slotIdx}
                    data-board-slot={`s${humanSeat}-${slotIdx}`}
                    className={`gf-unit-slot is-empty ${isDropSlot ? 'is-drop-ready' : ''}`}
                  >
                    <span className="gf-slot-num">{isDropSlot ? 'DEPLOY' : `U${slotIdx + 1}`}</span>
                  </div>
                );
              }
              const stats = getEffectiveStats(state, humanSeat, u);
              const canAtk = !isBoardTargetMode && !isBoardBlockMode && (attackTargetsByUnit.get(u.uid)?.length ?? 0) > 0;
              const unitActs = isBoardTargetMode || isBoardBlockMode ? [] : activatesBySource.get(u.uid) ?? [];
              const isSelected = selectedAttackerUid === u.uid;
              const boardPickOpt = isBoardTargetMode ? boardPickOptionByUnitUid.get(u.uid) : undefined;
              const isBoardPickable = Boolean(boardPickOpt) || (isBoardBlockMode && legalBlockerUids.has(u.uid));
              const isBoardPicked =
                Boolean(boardPickOpt && selectedChoiceIds.includes(boardPickOpt.id)) ||
                (isBoardBlockMode && selectedChoiceIds[0] === u.uid);
              const isFighting = state.battle?.attackerUid === u.uid || (state.battle?.target.kind === 'unit' && state.battle.target.unitUid === u.uid);
              const isBoardDimmed = !isFighting && ((isBoardTargetMode || isBoardBlockMode) && !isBoardPickable);
              const isDropOnUnit =
                dragPilotTargets.has(u.uid) ||
                dragUnicornAltTargets.has(u.uid) ||
                (dragCanDeployUnit && me.units.length >= 6);
              const isBattling =
                state.battle &&
                (state.battle.attackerUid === u.uid ||
                  (state.battle.target.kind === 'unit' && state.battle.target.unitUid === u.uid));
              const isJustDeployed = recentDeployUids.has(u.uid);
              const isLunging = recentAttackUids.has(u.uid);

              return (
                <div
                  key={u.uid}
                  data-drop-slot={slotIdx}
                  data-board-slot={`s${humanSeat}-${slotIdx}`}
                  data-friendly-unit-uid={u.uid}
                  className={[
                    'gf-unit-slot',
                    isSelected ? 'is-selected-slot' : '',
                    isDropOnUnit ? 'is-drop-ready' : '',
                    isBoardPickable ? 'is-board-pickable' : '',
                    isBoardPicked ? 'is-board-picked' : '',
                    isBoardDimmed ? 'is-board-dimmed' : '',
                    canAtk ? 'is-attack-draggable' : '',
                    isBattling ? 'is-battling-me' : '',
                    isJustDeployed ? 'is-just-deployed' : '',
                    isLunging ? 'is-lunging-up' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onPointerDown={ev => {
                    if ((ev.target as HTMLElement).closest('button')) return;
                    if (canAtk) handleUnitAttackPointerDown(ev, u);
                  }}
                  onClick={() => {
                    if (Date.now() < suppressNextClickUntilRef.current) return;
                    if (isBoardTargetMode || isBoardBlockMode) {
                      if (isBoardPickable) handleBoardUnitPick(u.uid);
                      return;
                    }
                    if (!isHumanTurn || state.phase !== 'main' || state.pending) return;
                    if (canAtk) {
                      setSelectedAttackerUid(prev => (prev === u.uid ? null : u.uid));
                    } else if (unitActs.length === 0) {
                      const why = whyNotAttack(state, humanSeat, u.uid);
                      if (why) showToast(why);
                    }
                  }}
                >
                  <CardFace
                    cardId={u.cardId}
                    size="slot"
                    unitStats={stats}
                    pilotCardId={u.pilot?.cardId ?? null}
                    rested={u.rested}
                    damage={u.damage}
                    playable={canAtk || unitActs.length > 0}
                    selected={isSelected || isBoardPicked}
                    targetable={isDropOnUnit || isBoardPickable}
                    dimmed={isBoardDimmed}
                  />
                  {isBoardPickable && (
                    <div className={`gf-pick-badge ${isBoardPicked ? 'is-picked' : ''}`}>
                      {isBoardPicked
                        ? isBoardBlockMode
                          ? 'BLOCKER ✓'
                          : state.pending?.max === 1
                            ? 'SELECTED ✓'
                            : 'PICKED ✓'
                        : isBoardBlockMode
                          ? 'BLOCK'
                          : 'PICK'}
                    </div>
                  )}
                  {isDropOnUnit && (
                    <div className="gf-drop-tag">
                      {dragPilotTargets.has(u.uid)
                        ? 'PAIR PILOT'
                        : dragUnicornAltTargets.has(u.uid)
                          ? 'DESTROY MODE'
                          : 'SCRAP & DEPLOY'}
                    </div>
                  )}
                  {unitActs.length > 0 && !drag && (
                    <button
                      className="gf-inline-act-btn"
                      onClick={ev => {
                        ev.stopPropagation();
                        dispatchSafe({
                          type: 'ACTIVATE_ABILITY',
                          sourceUid: unitActs[0].sourceUid,
                          abilityKey: unitActs[0].abilityKey,
                        });
                      }}
                    >
                      ACTIVATE
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* RIGHT COLUMN: Piles (Clickable Open Info), Resource Bay & End Turn Lever */}
        <aside className="gf-col-right">
          {/* Opponent Piles + Resources */}
          <div className="gf-opp-supply">
            <div className="gf-pile-cluster" data-geo="opp-piles">
              <PileStack
                kind="deck"
                foe
                label="DECK"
                count={opp.deck.length}
                onOpen={() => showToast(`Enemy deck: ${opp.deck.length} cards left (face-down)`)}
              />
              <PileStack
                kind="trash"
                foe
                label="TRASH"
                count={opp.trash.length}
                topCardId={opp.trash[opp.trash.length - 1]?.cardId}
                zone={`trash-${oppSeat}`}
                onOpen={() => setPileView('opp-trash')}
              />
              {opp.exile.length > 0 && (
                <PileStack
                  kind="exile"
                  foe
                  label="EXILE"
                  count={opp.exile.length}
                  topCardId={opp.exile[opp.exile.length - 1]?.cardId}
                  onOpen={() => setPileView('opp-exile')}
                />
              )}
            </div>
            <div className="gf-opp-res-pill" data-board-zone={`resources-${oppSeat}`} data-geo="opp-resources">
              FOE RES <strong>{opp.resources.filter(r => !r.rested).length}/{opp.resources.length}</strong>
            </div>
          </div>

          {/* Primary Turn / Action Ignition Button */}
          <div className="gf-lever-box" data-geo="lever">
            {canPassAction ? (
              <button
                className="gf-end-turn-btn is-action-step"
                data-testid="pass-action-btn"
                onClick={() => dispatchSafe({ type: 'PASS_ACTION_STEP' })}
              >
                <LeverHandle />
                <span className="gf-lever-text">PASS ACTION</span>
              </button>
            ) : (
              <button
                className={`gf-end-turn-btn ${noMainMovesLeft ? 'is-jobs-done' : ''}`}
                data-testid="end-turn-btn"
                disabled={!canEndMain}
                onClick={() => dispatchSafe({ type: 'END_MAIN_PHASE' })}
              >
                <LeverHandle />
                <span className="gf-lever-text">
                  {canEndMain ? (noMainMovesLeft ? 'END TURN ✓' : 'END TURN') : aiThinking ? 'AI TURN' : 'WAIT'}
                </span>
              </button>
            )}
          </div>

          {/* Player Resource Bay (Regular + EX Resources; pulses spend on drag!) */}
          <div className="gf-resource-bay" data-geo="resources" data-board-zone={`resources-${humanSeat}`}>
            <div className="gf-zone-label">
              RESOURCES <strong>{me.resources.filter(r => !r.rested).length}/{me.resources.length}</strong>
              <span className="gf-res-deck-sub"> (Deck {me.resourceDeckCount})</span>
            </div>
            <div className="gf-resource-cells">
              {me.resources.map((r, idx) => (
                <div
                  key={r.uid}
                  className={[
                    'gf-res-cell',
                    r.isEx ? 'is-ex' : 'is-reg',
                    r.rested ? 'is-rested' : 'is-active',
                    pulsedResSet.has(idx) ? 'is-pulsing' : '',
                  ].join(' ')}
                >
                  {r.isEx ? 'EX' : 'R'}
                </div>
              ))}
            </div>
          </div>
        </aside>
      </main>

      {/* BOTTOM HAND (Rule 30 Centered + Rule 31 Drag-to-Play Only; separated whenever room allows!) */}
      <footer className="gf-hand-tray" data-drop-zone="hand" data-board-zone={`hand-${humanSeat}`} data-testid="player-hand">
        <div className="gf-pile-cluster gf-my-deck" data-geo="my-deck">
          <PileStack kind="deck" label="DECK" count={me.deck.length} onOpen={() => setPileView('my-deck')} />
        </div>
        <div className="gf-hand-fan" data-geo="hand">
          {me.hand.map(c => {
            const isPlayable = playableHandUids.has(c.uid);
            const isBeingDragged = drag?.active && drag.cardUid === c.uid;
            return (
              <div
                key={c.uid}
                className={`gf-hand-card-wrap ${isBeingDragged ? 'is-dragging-source' : ''}`}
              >
                <div className="gf-hand-card">
                  {coinFlip ? (
                    <CardBack />
                  ) : (
                    <CardFace
                      cardId={c.cardId}
                      size="slot"
                      playable={isPlayable}
                      dimmed={isHumanTurn && state.phase === 'main' && !isPlayable}
                      onPointerDown={e => handleHandPointerDown(e, c.uid, c.cardId)}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div className="gf-pile-cluster gf-my-discard" data-geo="my-discard">
          <PileStack
            kind="trash"
            label="TRASH"
            count={me.trash.length}
            topCardId={me.trash[me.trash.length - 1]?.cardId}
            zone={`trash-${humanSeat}`}
            onOpen={() => setPileView('my-trash')}
          />
          {me.exile.length > 0 && (
            <PileStack
              kind="exile"
              label="EXILE"
              count={me.exile.length}
              topCardId={me.exile[me.exile.length - 1]?.cardId}
              onOpen={() => setPileView('my-exile')}
            />
          )}
        </div>
      </footer>

      {/* DRAG GHOST */}
      {drag?.active && dragCardDef && (
        <div
          className="gf-drag-ghost"
          style={{
            left: drag.x,
            top: drag.pointerType !== 'mouse' ? drag.y - 54 : drag.y,
          }}
        >
          <CardFace cardId={drag.cardId} size="sm" playable disableZoom />
          <div className="gf-drag-hint">
            {dragCanDeployUnit
              ? me.units.length >= 6
                ? 'Drop on friendly Unit to Scrap & Deploy'
                : 'Drop on open Battle Slot'
              : dragCanDeployBase
                ? 'Drop on Base Pedestal'
                : dragPilotTargets.size > 0
                  ? 'Drop on unpaired Unit'
                  : 'Drop on Battlefield'}
          </div>
        </div>
      )}

      {/* DRAG-TO-ATTACK LIVE TARGETING LASER OVERLAY */}
      {attackDrag && (
        <div className="gf-attack-drag-layer" data-testid="attack-drag-laser" aria-hidden="true">
          <svg className="gf-attack-drag-svg" width="100%" height="100%">
            <defs>
              <marker
                id="gf-atk-arrow"
                viewBox="0 0 14 14"
                refX="10"
                refY="7"
                markerWidth="10"
                markerHeight="10"
                orient="auto"
              >
                <path
                  d="M 1 1 L 13 7 L 1 13 L 4 7 Z"
                  fill={attackDrag.hoverValid ? '#facc15' : '#fb7185'}
                  stroke="#050811"
                  strokeWidth="1"
                />
              </marker>
            </defs>
            <line
              x1={attackDrag.fromX}
              y1={attackDrag.fromY}
              x2={attackDrag.x}
              y2={attackDrag.y}
              stroke={attackDrag.hoverValid ? '#facc15' : '#fb7185'}
              strokeWidth="10"
              strokeLinecap="round"
              opacity="0.32"
            />
            <line
              x1={attackDrag.fromX}
              y1={attackDrag.fromY}
              x2={attackDrag.x}
              y2={attackDrag.y}
              stroke={attackDrag.hoverValid ? '#fef08a' : '#fb7185'}
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray="12 8"
              markerEnd="url(#gf-atk-arrow)"
              className="gf-attack-drag-line"
            />
            <circle
              cx={attackDrag.x}
              cy={attackDrag.y}
              r={attackDrag.hoverValid ? 28 : 18}
              fill={attackDrag.hoverValid ? 'rgba(250, 204, 21, 0.16)' : 'rgba(251, 113, 133, 0.12)'}
              stroke={attackDrag.hoverValid ? '#facc15' : '#fb7185'}
              strokeWidth="3"
            />
          </svg>
          <div
            className={`gf-attack-drag-pill ${attackDrag.hoverValid ? 'is-locked' : ''}`}
            style={{ left: attackDrag.x, top: Math.max(44, attackDrag.y - 38) }}
          >
            {attackDrag.hoverLabel ?? 'DRAG TO ENEMY MECHA OR BASE'}
          </div>
        </div>
      )}

      {/* TOAST */}
      {toast && (
        <div className="gf-toast" role="status" data-testid="battle-toast">
          {toast}
        </div>
      )}

      {/* LOG-DRIVEN KINETIC FX & 3s PULSATING CARD SPOTLIGHT (Rule 34 — click anywhere to skip!) */}
      <BattleFxLayer
        log={state.log}
        speed={speed}
        humanSeat={humanSeat}
        notices={stage.beat?.kind === 'play' ? stage.beat.notices : NO_NOTICES}
        onNoticesDone={stage.advance}
        onBoardShake={triggerBoardShake}
      />

      {/* ANIME PILOT COMMLINK CALLOUTS & RIVAL CLASH BANTER */}
      <PilotCalloutOverlay state={state} humanSeat={humanSeat} speed={speed} disabled={Boolean(coinFlip)} />

      {/* SLIDING LOG DRAWER (Rule 30 + interactive underlined card & target refs!) */}
      {logOpen && (
        <div className="gf-log-drawer" data-testid="log-drawer">
          <div className="gf-log-header">
            <div className="gf-log-header-title">
              <span>BATTLE LOG</span>
              <span className="gf-log-hint">Hover / tap underlined cards to inspect</span>
            </div>
            <button className="gf-hud-btn" onClick={() => setLogOpen(false)}>
              CLOSE
            </button>
          </div>
          <div className="gf-log-list">
            {[...state.log].reverse().map(ev => (
              <div key={ev.seq} className={`gf-log-item gf-log-seat-${ev.seat}`}>
                <span className="gf-log-turn">T{ev.turn}</span>
                <LogMessage event={ev} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PRE-MULLIGAN COIN FLIP MODAL (Official Bandai GCG Q9: winner chooses 1st or 2nd before looking at starting hand!) */}
      {coinFlip && state.phase === 'mulligan' && onChooseFirstSeat && (
        <CoinFlipModal
          playerWonFlip={coinFlip.playerWonFlip}
          aiChosenFirstSeat={coinFlip.aiChosenFirstSeat}
          playerDeckName={me.deckName}
          oppDeckName={opp.deckName}
          onChooseFirstSeat={onChooseFirstSeat}
        />
      )}

      {/* MULLIGAN MODAL (Rule 33: visual card faces + clear 1st / 2nd turn order banner!) */}
      {!coinFlip && isHumanTurn && state.phase === 'mulligan' && (
        <div className="gf-modal-backdrop">
          <div className="gf-modal-panel" data-testid="mulligan-modal">
            <h2 className="gf-modal-title">STARTING HAND — MULLIGAN</h2>
            <div
              className={`gf-mulligan-turn-banner ${state.firstSeat === humanSeat ? 'is-first' : 'is-second'}`}
              data-testid="mulligan-turn-order"
            >
              {state.firstSeat === humanSeat ? (
                <>
                  <span className="gf-mulligan-order-pill">GOING FIRST</span>
                  <span>You take Turn 1 (place 1 Resource &amp; draw 1 card first).</span>
                </>
              ) : (
                <>
                  <span className="gf-mulligan-order-pill">GOING SECOND • +1 EX RESOURCE</span>
                  <span>Opponent goes first. You start with 1 bonus EX Resource!</span>
                </>
              )}
            </div>
            <p className="gf-modal-sub">
              You may redraw your entire 5-card starting hand once (returns old hand to bottom, draws 5, then shuffles).
            </p>
            <div className="gf-card-grid">
              {me.hand.map(c => (
                <CardFace key={c.uid} cardId={c.cardId} size="md" />
              ))}
            </div>
            <div className="gf-modal-actions">
              <button
                className="gf-btn-primary"
                data-testid="mulligan-keep"
                onClick={() => dispatchSafe({ type: 'MULLIGAN', keep: true })}
              >
                Keep Starting Hand
              </button>
              <button
                className="gf-btn-secondary"
                data-testid="mulligan-redraw"
                onClick={() => dispatchSafe({ type: 'MULLIGAN', keep: false })}
              >
                Redraw 5 Cards
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BLOCK STEP MODAL (fallback only if a blocker isn't on board — normally handled directly on the battlefield!) */}
      {isHumanTurn && state.phase === 'battle_block' && state.battle && !isBoardBlockMode && !hidePromptModal && (
        <div className="gf-modal-backdrop">
          <div className="gf-modal-panel" data-testid="block-modal">
            <div className="gf-modal-top-row">
              <h2 className="gf-modal-title">BLOCK STEP — INTERCEPT ATTACK?</h2>
              <button className="gf-hud-btn" onClick={() => setHidePromptModal(true)}>
                Hide — Check Board
              </button>
            </div>
            <p className="gf-modal-sub">
              Enemy attack incoming! Choose an active Unit with &lt;Blocker&gt; to rest and intercept, or let it through.
            </p>
            <div className="gf-card-grid">
              {actions
                .filter((a): a is Extract<Action, { type: 'DECLARE_BLOCK' }> => a.type === 'DECLARE_BLOCK' && a.blockerUid !== null)
                .map(a => {
                  const u = me.units.find(x => x.uid === a.blockerUid)!;
                  const s = getEffectiveStats(state, humanSeat, u);
                  const chosen = selectedChoiceIds[0] === u.uid;
                  return (
                    <div key={u.uid} className="gf-picker-tile" onClick={() => setSelectedChoiceIds([u.uid])}>
                      <CardFace cardId={u.cardId} size="md" unitStats={s} pilotCardId={u.pilot?.cardId ?? null} selected={chosen} />
                    </div>
                  );
                })}
            </div>
            <div className="gf-modal-actions">
              <button
                className="gf-btn-primary"
                disabled={selectedChoiceIds.length === 0}
                onClick={() => dispatchSafe({ type: 'DECLARE_BLOCK', blockerUid: selectedChoiceIds[0] })}
              >
                {selectedChoiceIds[0]
                  ? `Block with ${getCardOrTokenMeta(me.units.find(u => u.uid === selectedChoiceIds[0])?.cardId ?? '').name}`
                  : 'Select a Blocker'}
              </button>
              <button
                className="gf-btn-secondary"
                onClick={() => dispatchSafe({ type: 'DECLARE_BLOCK', blockerUid: null })}
              >
                Let Attack Through
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PENDING CHOICE MODAL (off-board choices: Hand, Trash, Deck, Burst, Modes; on-board mechas pick directly on the field!) */}
      {isHumanTurn && state.pending && !isBoardTargetMode && !hidePromptModal && (
        <div className="gf-modal-backdrop">
          <div className="gf-modal-panel" data-testid="choice-modal">
            <div className="gf-modal-top-row">
              <h2 className="gf-modal-title">
                {state.pending.sourceCardId ? CARDS[state.pending.sourceCardId]?.name ?? 'DECISION' : 'DECISION'}
              </h2>
              <button className="gf-hud-btn" onClick={() => setHidePromptModal(true)}>
                Hide — Check Board
              </button>
            </div>
            <p className="gf-modal-sub">{state.pending.prompt}</p>

            {state.pending.options.some(o => Boolean(o.cardId)) ? (
              <div className="gf-card-grid">
                {state.pending.options.map(opt => {
                  const isPicked = selectedChoiceIds.includes(opt.id);
                  return (
                    <div
                      key={opt.id}
                      className={`gf-picker-tile ${isPicked ? 'is-picked' : ''}`}
                      onClick={() => {
                        setSelectedChoiceIds(prev => {
                          if (prev.includes(opt.id)) return prev.filter(x => x !== opt.id);
                          if (state.pending!.max === 1) return [opt.id];
                          if (prev.length >= state.pending!.max) return prev;
                          return [...prev, opt.id];
                        });
                      }}
                    >
                      {opt.cardId ? (
                        <CardFace cardId={opt.cardId} size="md" selected={isPicked} />
                      ) : (
                        <div className={`gf-choice-btn-card ${isPicked ? 'is-picked' : ''}`}>{opt.label}</div>
                      )}
                      <div className="gf-picker-label">{opt.label}</div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="gf-choice-btn-row">
                {state.pending.options.map(opt => {
                  const isPicked = selectedChoiceIds.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      className={isPicked ? 'gf-btn-primary' : 'gf-btn-secondary'}
                      onClick={() => setSelectedChoiceIds([opt.id])}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="gf-modal-actions">
              <button
                className="gf-btn-primary"
                disabled={
                  selectedChoiceIds.length < state.pending.min ||
                  selectedChoiceIds.length > state.pending.max ||
                  (state.pending.allowedCounts !== undefined &&
                    !state.pending.allowedCounts.includes(selectedChoiceIds.length))
                }
                onClick={() => dispatchSafe({ type: 'ANSWER_CHOICE', choiceIds: selectedChoiceIds })}
              >
                {selectedChoiceIds.length > 0
                  ? `Confirm (${selectedChoiceIds
                      .map(id => state.pending!.options.find(o => o.id === id)?.label ?? id)
                      .join(', ')})`
                  : state.pending.min === 0
                    ? 'Decline / Skip'
                    : `Select ${state.pending.min}${state.pending.max > state.pending.min ? `–${state.pending.max}` : ''}`}
              </button>
              {state.pending.min === 0 && (
                <button
                  className="gf-btn-secondary"
                  onClick={() => dispatchSafe({ type: 'ANSWER_CHOICE', choiceIds: [] })}
                >
                  Decline
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* FLOATING RESTORE PILL WHEN MODAL IS HIDDEN TO CHECK BOARD */}
      {isHumanTurn && hidePromptModal && (state.pending || state.phase === 'battle_block') && (
        <button className="gf-return-prompt-pill" onClick={() => setHidePromptModal(false)}>
          Return to Active Prompt
        </button>
      )}

      {/* SCRAP & DEPLOY CONFIRMATION (Rule 31 & 33) */}
      {scrapConfirm && (
        <div className="gf-modal-backdrop">
          <div className="gf-modal-panel">
            <h2 className="gf-modal-title">BATTLE AREA FULL — SCRAP &amp; DEPLOY</h2>
            <p className="gf-modal-sub">
              Scrap <strong>{scrapConfirm.scrapName}</strong> (sent to trash, not destroyed) to deploy{' '}
              <strong>{CARDS[scrapConfirm.cardId]?.name}</strong>?
            </p>
            <div className="gf-modal-actions">
              <button
                className="gf-btn-primary"
                onClick={() =>
                  dispatchSafe({
                    type: 'DEPLOY_UNIT',
                    cardUid: scrapConfirm.cardUid,
                    scrapUnitUid: scrapConfirm.scrapUnitUid,
                  })
                }
              >
                Scrap {scrapConfirm.scrapName} &amp; Deploy {CARDS[scrapConfirm.cardId]?.name}
              </button>
              <button className="gf-btn-secondary" onClick={() => setScrapConfirm(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OPEN-INFORMATION PILE VIEWER MODAL (Rule 30 & 33) */}
      {pileCards && (
        <div className="gf-modal-backdrop" onClick={() => setPileView(null)}>
          <div className="gf-modal-panel gf-modal-wide" onClick={e => e.stopPropagation()} data-testid="pile-viewer-modal">
            <div className="gf-modal-top-row">
              <h2 className="gf-modal-title">{pileCards.title}</h2>
              <button className="gf-hud-btn" onClick={() => setPileView(null)}>
                CLOSE
              </button>
            </div>
            {pileCards.items.length === 0 ? (
              <p className="gf-modal-sub">No cards in this zone.</p>
            ) : (
              <div className="gf-card-grid">
                {pileCards.items.map((item, idx) => (
                  <CardFace key={`${item.cardId}-${idx}`} cardId={item.cardId} size="md" countBadge={item.count} />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* UNIT-VS-UNIT COMBAT FORECAST MODAL */}
      {(() => {
        if (!attackPreview || !isHumanTurn || state.phase !== 'main' || state.pending) return null;
        const forecast = previewUnitCombat(state, humanSeat, attackPreview.attackerUid, attackPreview.defenderUid);
        if (!forecast) return null;
        return (
          <CombatForecastModal
            forecast={forecast}
            onCancel={() => setAttackPreview(null)}
            onProceed={() =>
              dispatchSafe({
                type: 'DECLARE_ATTACK',
                attackerUid: attackPreview.attackerUid,
                target: { kind: 'unit', unitUid: attackPreview.defenderUid },
              })
            }
          />
        );
      })()}

      {/* ANIME FINISHER END-OF-MATCH SEQUENCE & COCKPIT FINALE */}
      {state.winner !== null && !coach && (
        <MatchEndFinale
          key={`${state.seed}-${state.winner}-${state.turn}`}
          state={state}
          humanSeat={humanSeat}
          speed={speed}
          mode={mode}
          onRematch={onRematch}
          onCupContinue={onCupContinue}
          onCopyReplay={onCopyReplay}
          onExitToMenu={onExitToMenu}
          onFinalePhaseChange={handleFinalePhaseChange}
        />
      )}
    </div>
  );
}
