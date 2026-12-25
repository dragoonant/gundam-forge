import React from 'react';
import { CARDS } from '../data/cards.ts';
import { TOKENS } from '../data/tokens.ts';
import type { LogEvent } from '../engine/types.ts';
import { useCardZoom } from './CardZoom.tsx';

interface NameEntry {
  name: string;
  cardId: string;
}

// Build longest-first card/token name lookup table once at module load
const ALL_CARD_NAMES: NameEntry[] = (() => {
  const seen = new Map<string, string>();
  for (const c of Object.values(CARDS)) {
    if (!seen.has(c.name)) seen.set(c.name, c.id);
  }
  for (const t of Object.values(TOKENS)) {
    if (!seen.has(t.name)) seen.set(t.name, t.id);
  }
  return [...seen.entries()]
    .map(([name, cardId]) => ({ name, cardId }))
    .sort((a, b) => b.name.length - a.name.length);
})();

function getMetaName(id?: string): string | null {
  if (!id) return null;
  return CARDS[id]?.name ?? TOKENS[id]?.name ?? null;
}

interface Segment {
  text: string;
  cardId?: string;
  role?: 'source' | 'target';
}

function tokenizeLogMessage(ev: LogEvent): { segments: Segment[]; matchedIds: Set<string> } {
  const msg = ev.message;
  // Prefer exact IDs referenced by this log event over generic name lookup
  const exactByName = new Map<string, { cardId: string; role: 'source' | 'target' }>();
  const srcId = ev.sourceCardId ?? (ev.via && CARDS[ev.via] ? ev.via : undefined);
  if (srcId) {
    const n = getMetaName(srcId);
    if (n) exactByName.set(n, { cardId: srcId, role: 'source' });
  }
  if (ev.cardId) {
    const n = getMetaName(ev.cardId);
    if (n && !exactByName.has(n)) {
      exactByName.set(n, {
        cardId: ev.cardId,
        role: ev.targetCardId === ev.cardId && srcId && srcId !== ev.cardId ? 'target' : 'source',
      });
    }
  }
  if (ev.targetCardId) {
    const n = getMetaName(ev.targetCardId);
    if (n && !exactByName.has(n)) {
      exactByName.set(n, { cardId: ev.targetCardId, role: 'target' });
    }
  }

  // Candidate names to scan (exact event names first, then catalog names that appear in msg)
  const candidates: Array<{ name: string; cardId: string; role: 'source' | 'target' }> = [];
  const added = new Set<string>();
  for (const [name, info] of exactByName.entries()) {
    if (msg.includes(name)) {
      candidates.push({ name, cardId: info.cardId, role: info.role });
      added.add(name);
    }
  }
  for (const entry of ALL_CARD_NAMES) {
    if (!added.has(entry.name) && entry.name.length >= 2 && msg.includes(entry.name)) {
      candidates.push({ name: entry.name, cardId: entry.cardId, role: 'source' });
      added.add(entry.name);
    }
  }
  // Sort longest first so "Wing Gundam Zero (EW)" beats "Wing Gundam"
  candidates.sort((a, b) => b.name.length - a.name.length);

  if (candidates.length === 0) {
    return { segments: [{ text: msg }], matchedIds: new Set() };
  }

  // Find non-overlapping matches left-to-right
  const matches: Array<{ start: number; end: number; cardId: string; role: 'source' | 'target' }> = [];
  let cursor = 0;
  while (cursor < msg.length) {
    let best: { start: number; end: number; cardId: string; role: 'source' | 'target' } | null = null;
    for (const cand of candidates) {
      const idx = msg.indexOf(cand.name, cursor);
      if (idx < 0) continue;
      // Avoid matching inside a word (e.g. "GM" inside "Gundam")
      const prevChar = idx > 0 ? msg[idx - 1] : ' ';
      const nextChar = idx + cand.name.length < msg.length ? msg[idx + cand.name.length] : ' ';
      const validLeft = !/[A-Za-z0-9]/.test(prevChar);
      const validRight = !/[A-Za-z0-9]/.test(nextChar);
      if (!validLeft || !validRight) continue;
      if (!best || idx < best.start || (idx === best.start && cand.name.length > best.end - best.start)) {
        best = { start: idx, end: idx + cand.name.length, cardId: cand.cardId, role: cand.role };
      }
    }
    if (!best) break;
    matches.push(best);
    cursor = best.end;
  }

  const segments: Segment[] = [];
  const matchedIds = new Set<string>();
  let pos = 0;
  for (const m of matches) {
    if (m.start > pos) segments.push({ text: msg.slice(pos, m.start) });
    segments.push({ text: msg.slice(m.start, m.end), cardId: m.cardId, role: m.role });
    matchedIds.add(m.cardId);
    pos = m.end;
  }
  if (pos < msg.length) segments.push({ text: msg.slice(pos) });

  return { segments, matchedIds };
}

export function LogMessage({ event }: { event: LogEvent }) {
  const { showZoom, clearZoom } = useCardZoom();
  const { segments, matchedIds } = tokenizeLogMessage(event);

  const handleEnter = (e: React.PointerEvent<HTMLButtonElement>, cardId: string) => {
    if (e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    showZoom({
      cardId,
      rect: { left: r.left, top: r.top, width: r.width, height: r.height },
      pointerType: 'mouse',
      preferLeft: true,
    });
  };

  const handleLeave = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== 'mouse') return;
    clearZoom({ keepPinned: true });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>, cardId: string) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    showZoom({
      cardId,
      rect: { left: r.left, top: r.top, width: r.width, height: r.height },
      pointerType: e.pointerType === 'mouse' ? 'mouse' : 'touch',
      pinned: true,
      preferLeft: true,
    });
  };

  const extraTargetId =
    event.targetCardId && !matchedIds.has(event.targetCardId) && getMetaName(event.targetCardId)
      ? event.targetCardId
      : null;

  return (
    <div className="gf-log-text">
      <span>
        {segments.map((seg, i) =>
          seg.cardId ? (
            <button
              key={i}
              type="button"
              data-log-card-ref="true"
              data-card-id={seg.cardId}
              className={`gf-log-card-link ${seg.role === 'target' ? 'is-target-ref' : 'is-source-ref'}`}
              onPointerEnter={e => handleEnter(e, seg.cardId!)}
              onPointerLeave={handleLeave}
              onPointerDown={e => handlePointerDown(e, seg.cardId!)}
            >
              {seg.text}
            </button>
          ) : (
            <React.Fragment key={i}>{seg.text}</React.Fragment>
          )
        )}
      </span>
      {extraTargetId && (
        <div className="gf-log-target-row">
          <span className="gf-log-target-arrow">→ Target: </span>
          <button
            type="button"
            data-log-card-ref="true"
            data-card-id={extraTargetId}
            className="gf-log-card-link is-target-ref"
            onPointerEnter={e => handleEnter(e, extraTargetId)}
            onPointerLeave={handleLeave}
            onPointerDown={e => handlePointerDown(e, extraTargetId)}
          >
            {getMetaName(extraTargetId)}
          </button>
        </div>
      )}
    </div>
  );
}
