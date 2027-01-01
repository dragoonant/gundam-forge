import { useCallback, useEffect, useRef, useState } from 'react';
import { getCardOrTokenMeta, type GameState, type Seat } from '../engine/index.ts';
import {
  pickPilotDeployCallout,
  pickRivalClashExchange,
  type PilotLine,
  type SelectedDeployCallout,
  type SelectedRivalExchange,
} from '../data/pilotQuotes.ts';
import { getCardArtUrl } from './artManifest.ts';
import { soundDirector } from '../audio/audio.ts';

type ActiveCallout =
  | {
      id: number;
      kind: 'deploy';
      seat: Seat;
      unitName: string;
      data: SelectedDeployCallout;
    }
  | {
      id: number;
      kind: 'rival';
      attackerSeat: Seat;
      defenderSeat: Seat;
      data: SelectedRivalExchange;
      showDefender: boolean;
    };

interface PilotCalloutOverlayProps {
  state: GameState;
  humanSeat: Seat;
  speed: 'full' | 'quick' | 'instant';
  disabled?: boolean;
}

function CommlinkCard({
  cardId,
  pilotName,
  series,
  badge,
  line,
  side,
  isFriendly,
  isLinked,
  isRival,
  testId,
  onDismiss,
}: {
  cardId: string;
  pilotName: string;
  series: string;
  badge: string;
  line: PilotLine;
  side: 'bottom-left' | 'top-right';
  isFriendly: boolean;
  isLinked?: boolean;
  isRival?: boolean;
  testId: string;
  onDismiss: () => void;
}) {
  const artUrl = getCardArtUrl(cardId);
  return (
    <button
      type="button"
      className={[
        'gf-callout-card',
        `is-${side}`,
        isFriendly ? 'is-friendly' : 'is-enemy',
        isLinked ? 'is-linked' : '',
        isRival ? 'is-rival' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-testid={testId}
      data-pilot={pilotName}
      onClick={onDismiss}
      aria-label={`${pilotName}: ${line.text}`}
    >
      <div className="gf-callout-portrait-wrap">
        {artUrl ? (
          <img className="gf-callout-portrait" src={artUrl} alt={pilotName} draggable={false} />
        ) : (
          <div className="gf-callout-portrait-fallback">{pilotName.slice(0, 2).toUpperCase()}</div>
        )}
        <span className="gf-callout-scan" aria-hidden="true" />
      </div>
      <div className="gf-callout-body">
        <div className="gf-callout-head">
          <span className="gf-callout-badge">{badge}</span>
          <span className="gf-callout-series">{series}</span>
          <span className="gf-callout-eq" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        </div>
        <div className="gf-callout-name">{pilotName}</div>
        <p className="gf-callout-quote">&ldquo;{line.text}&rdquo;</p>
      </div>
    </button>
  );
}

export function PilotCalloutOverlay({ state, humanSeat, speed, disabled = false }: PilotCalloutOverlayProps) {
  const [callout, setCallout] = useState<ActiveCallout | null>(null);
  const lastSeqRef = useRef<number>(state.log[state.log.length - 1]?.seq ?? 0);
  const lastSeedRef = useRef<number>(state.seed);
  const nextIdRef = useRef(1);
  const replyTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const dismiss = useCallback(() => {
    clearTimers();
    soundDirector.stopVoice();
    setCallout(null);
  }, [clearTimers]);

  // Clear callouts on unmount or match end
  useEffect(() => () => {
    clearTimers();
    soundDirector.stopVoice();
  }, [clearTimers]);
  useEffect(() => {
    if (disabled || state.winner !== null || speed === 'instant') {
      dismiss();
    }
  }, [disabled, state.winner, speed, dismiss]);

  // Watch fresh log events for Pilot pairings/links and Rival combat clashes
  useEffect(() => {
    const newest = state.log[state.log.length - 1]?.seq ?? 0;
    if (state.seed !== lastSeedRef.current || newest < lastSeqRef.current) {
      lastSeedRef.current = state.seed;
      lastSeqRef.current = newest;
      dismiss();
      return;
    }
    if (disabled || state.winner !== null || speed === 'instant') {
      lastSeqRef.current = newest;
      return;
    }

    const fresh = state.log.filter(ev => ev.seq > lastSeqRef.current);
    if (fresh.length === 0) return;
    lastSeqRef.current = fresh[fresh.length - 1].seq;

    const triggerRival = (
      rival: SelectedRivalExchange,
      attSeat: Seat,
      defSeat: Seat,
      defaultReplyDelayMs: number,
      defaultTotalHoldMs: number
    ) => {
      clearTimers();
      const id = ++nextIdRef.current;
      setCallout({
        id,
        kind: 'rival',
        attackerSeat: attSeat,
        defenderSeat: defSeat,
        data: rival,
        showDefender: false,
      });

      soundDirector.preloadVoice(rival.defenderLine.audioUrl);

      const scheduleDefender = (delayMs: number) => {
        if (replyTimerRef.current !== null) window.clearTimeout(replyTimerRef.current);
        replyTimerRef.current = window.setTimeout(() => {
          if (nextIdRef.current !== id) return;
          setCallout(cur => (cur && cur.id === id && cur.kind === 'rival' ? { ...cur, showDefender: true } : cur));
          void soundDirector.playVoice(rival.defenderLine.audioUrl).then(defDur => {
            if (nextIdRef.current !== id || !defDur) return;
            const remaining = Math.min(7000, Math.max(2200, defDur + 550));
            if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
            hideTimerRef.current = window.setTimeout(() => {
              setCallout(cur => (cur && cur.id === id ? null : cur));
            }, remaining);
          });
        }, delayMs);
      };

      scheduleDefender(defaultReplyDelayMs);
      hideTimerRef.current = window.setTimeout(() => {
        setCallout(cur => (cur && cur.id === id ? null : cur));
      }, defaultTotalHoldMs);

      void soundDirector.playVoice(rival.attackerLine.audioUrl).then(attDur => {
        if (nextIdRef.current !== id || !attDur) return;
        const syncedDelay = Math.min(6000, Math.max(defaultReplyDelayMs, attDur + 140));
        scheduleDefender(syncedDelay);
        const syncedTotal = Math.min(13000, Math.max(defaultTotalHoldMs, syncedDelay + 4200));
        if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = window.setTimeout(() => {
          setCallout(cur => (cur && cur.id === id ? null : cur));
        }, syncedTotal);
      });
    };

    // Priority 1: Check Rival Clash on ATTACK_DECLARE or BLOCK_DECLARE (highest drama!)
    for (let i = fresh.length - 1; i >= 0; i--) {
      const ev = fresh[i];
      if (ev.type === 'ATTACK_DECLARE' && ev.unitUid && ev.targetUid) {
        const attSeat = ev.seat;
        const defSeat: Seat = ev.targetSeat ?? (attSeat === 0 ? 1 : 0);
        const attUnit = state.players[attSeat].units.find(u => u.uid === ev.unitUid);
        const defUnit = state.players[defSeat].units.find(u => u.uid === ev.targetUid);
        const rival = pickRivalClashExchange(attUnit?.pilot?.cardId, defUnit?.pilot?.cardId);
        if (rival) {
          triggerRival(rival, attSeat, defSeat, speed === 'quick' ? 680 : 1050, speed === 'quick' ? 3200 : 4900);
          return;
        }
      }

      if (ev.type === 'BLOCK_DECLARE' && ev.unitUid && state.battle) {
        const defSeat = ev.seat;
        const attSeat = state.battle.attackerSeat;
        const attUnit = state.players[attSeat].units.find(u => u.uid === state.battle!.attackerUid);
        const blockerUnit = state.players[defSeat].units.find(u => u.uid === ev.unitUid);
        const rival = pickRivalClashExchange(attUnit?.pilot?.cardId, blockerUnit?.pilot?.cardId);
        if (rival) {
          triggerRival(rival, attSeat, defSeat, speed === 'quick' ? 650 : 950, speed === 'quick' ? 3100 : 4800);
          return;
        }
      }
    }

    // Priority 2: Check Pilot Played (PILOT_PAIR or LINK_ACTIVATE)
    for (let i = fresh.length - 1; i >= 0; i--) {
      const ev = fresh[i];
      if ((ev.type === 'PILOT_PAIR' || ev.type === 'LINK_ACTIVATE') && ev.cardId) {
        const isLinked = ev.type === 'LINK_ACTIVATE';
        const picked = pickPilotDeployCallout(ev.cardId, isLinked);
        if (picked) {
          clearTimers();
          const id = ++nextIdRef.current;
          const unitName = ev.targetCardId ? getCardOrTokenMeta(ev.targetCardId).name : '';
          const holdMs = speed === 'quick' ? 2500 : 3900;
          setCallout({
            id,
            kind: 'deploy',
            seat: ev.seat,
            unitName,
            data: picked,
          });
          hideTimerRef.current = window.setTimeout(() => {
            setCallout(cur => (cur && cur.id === id ? null : cur));
          }, holdMs);
          void soundDirector.playVoice(picked.line.audioUrl).then(dur => {
            if (nextIdRef.current !== id || !dur) return;
            const syncedHold = Math.min(7800, Math.max(holdMs, dur + 550));
            if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
            hideTimerRef.current = window.setTimeout(() => {
              setCallout(cur => (cur && cur.id === id ? null : cur));
            }, syncedHold);
          });
          return;
        }
      }
    }
  }, [state, humanSeat, speed, disabled, clearTimers, dismiss]);

  if (!callout) return null;

  if (callout.kind === 'deploy') {
    const isFriendly = callout.seat === humanSeat;
    return (
      <div className="gf-callout-layer" aria-live="polite">
        <CommlinkCard
          key={callout.id}
          cardId={callout.data.pilotCardId}
          pilotName={callout.data.pilotName}
          series={callout.unitName ? `${callout.data.series} • ${callout.unitName}` : callout.data.series}
          badge={callout.data.isLinked ? 'LINK SYNC' : 'PILOT COMMLINK'}
          line={callout.data.line}
          side={isFriendly ? 'bottom-left' : 'top-right'}
          isFriendly={isFriendly}
          isLinked={callout.data.isLinked}
          testId="pilot-callout"
          onDismiss={dismiss}
        />
      </div>
    );
  }

  // Rival 2-beat back-and-forth exchange
  const attFriendly = callout.attackerSeat === humanSeat;
  const defFriendly = callout.defenderSeat === humanSeat;
  return (
    <div className="gf-callout-layer is-rival-clash" data-testid="rival-callout" aria-live="polite">
      <CommlinkCard
        key={`${callout.id}-att`}
        cardId={callout.data.attackerCardId}
        pilotName={callout.data.attackerName}
        series={callout.data.series}
        badge="RIVAL CLASH"
        line={callout.data.attackerLine}
        side={attFriendly ? 'bottom-left' : 'top-right'}
        isFriendly={attFriendly}
        isRival
        testId="rival-callout-attacker"
        onDismiss={dismiss}
      />
      {callout.showDefender && (
        <CommlinkCard
          key={`${callout.id}-def`}
          cardId={callout.data.defenderCardId}
          pilotName={callout.data.defenderName}
          series={callout.data.series}
          badge="RIVAL COUNTER"
          line={callout.data.defenderLine}
          side={defFriendly ? 'bottom-left' : 'top-right'}
          isFriendly={defFriendly}
          isRival
          testId="rival-callout-defender"
          onDismiss={dismiss}
        />
      )}
    </div>
  );
}
