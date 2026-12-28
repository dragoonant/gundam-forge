import { useEffect, useRef, useState } from 'react';
import { LESSONS, type Lesson } from '../tutorial/lessons.ts';
import { CardFace } from './CardFace.tsx';

export const ANATOMY_ID = 'anatomy';
export const LESSON_COUNT = LESSONS.length + 1;

const LESSON_CARDS: Record<string, string> = {
  [ANATOMY_ID]: 'ST01-010',
  resources: 'ST01-005',
  link: 'ST01-001',
  shields: 'ST01-015',
  blocking: 'GD01-086',
  commands: 'ST03-013',
  keywords: 'GD05-055',
  finish: 'ST02-014',
};

const ROWS = [
  { id: ANATOMY_ID, num: 1, title: 'Cards & Board Tour', teaches: 'What every number on a card means, and what each part of the board is for' },
  ...LESSONS,
];

export function TutorialDojoScreen({
  done,
  onBack,
  onOpen,
}: {
  done: string[];
  onBack: () => void;
  onOpen: (id: string) => void;
}) {
  const next = ROWS.find(r => !done.includes(r.id));
  return (
    <div className="gf-screen gf-dojo" data-testid="dojo-screen">
      <header className="gf-dojo-head">
        <div>
          <div className="gf-kicker">PILOT TRAINING</div>
          <h2>Tutorial Dojo</h2>
          <p>
            About a minute each, on the real game board. Your saved match is never touched.
          </p>
        </div>
        <div className="gf-dojo-head-side">
          <strong data-testid="dojo-progress">
            {done.length} of {ROWS.length} done
          </strong>
          <button className="gf-btn-secondary" data-testid="dojo-back" onClick={onBack}>
            Back to Title
          </button>
        </div>
      </header>

      <ol className="gf-dojo-grid">
        {ROWS.map(r => {
          const isDone = done.includes(r.id);
          return (
            <li key={r.id}>
              <button
                className={`gf-dojo-card ${isDone ? 'is-done' : ''} ${next?.id === r.id ? 'is-next' : ''}`}
                data-testid={`lesson-${r.id}`}
                onClick={() => onOpen(r.id)}
              >
                <span className="gf-dojo-card-art">
                  <CardFace cardId={LESSON_CARDS[r.id]} size="slot" disableZoom />
                </span>
                <span className="gf-dojo-card-body">
                  <span className="gf-dojo-num">
                    LESSON {r.num}
                    {isDone ? <em>✓ DONE</em> : next?.id === r.id ? <em>UP NEXT</em> : null}
                  </span>
                  <strong>{r.title}</strong>
                  <span>{r.teaches}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

interface Ring {
  l: number;
  t: number;
  w: number;
  h: number;
}

/** Pulsing rings around the board areas a step talks about. They follow the board if it moves. */
function Beacons({ selectors }: { selectors: string[] }) {
  const [rings, setRings] = useState<Ring[]>([]);
  const key = selectors.join('|');
  useEffect(() => {
    const measure = () => {
      const next: Ring[] = [];
      // While a window is open, only point at things inside it
      const modal = document.querySelector('.gf-modal-backdrop');
      for (const sel of key.split('|')) {
        const el = document.querySelector(sel);
        if (modal && !(el && modal.contains(el))) continue;
        const r = el?.getBoundingClientRect();
        if (r && r.width > 0) next.push({ l: Math.round(r.left) - 4, t: Math.round(r.top) - 4, w: Math.round(r.width) + 8, h: Math.round(r.height) + 8 });
      }
      setRings(prev => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    measure();
    const id = window.setInterval(measure, 200);
    return () => window.clearInterval(id);
  }, [key]);
  return (
    <>
      {rings.map((r, i) => (
        <div key={i} className="gf-beacon" data-testid="beacon" aria-hidden="true" style={{ left: r.l, top: r.t, width: r.w, height: r.h }} />
      ))}
    </>
  );
}

export function LessonCoach({
  lesson,
  step,
  nudge,
  quiet,
  isLast,
  onExit,
  onReplay,
  onNext,
  onKeepPlaying,
}: {
  lesson: Lesson;
  step: number;
  nudge: { text: string; n: number } | null;
  /** True while a big announcement is on screen: the rings wait their turn. */
  quiet: boolean;
  isLast: boolean;
  onExit: () => void;
  onReplay: () => void;
  onNext: () => void;
  onKeepPlaying: (() => void) | null;
}) {
  const complete = step >= lesson.steps.length;
  const current = complete ? null : lesson.steps[step];

  // Pop-up windows open below the strip, whatever height its text needs
  const stripRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const ro = new ResizeObserver(() => strip.parentElement?.style.setProperty('--coach-h', `${strip.offsetHeight}px`));
    ro.observe(strip);
    return () => ro.disconnect();
  }, []);

  return (
    <>
      <section ref={stripRef} className={`gf-coach ${complete ? 'is-complete' : ''}`} data-geo="coach" data-testid="lesson-coach" aria-live="polite">
        <div className="gf-coach-tag">
          <strong>LESSON {lesson.num}</strong>
          <span className="gf-coach-title">{lesson.title}</span>
          <span className="gf-coach-dots" aria-label={complete ? 'Lesson complete' : `Step ${step + 1} of ${lesson.steps.length}`}>
            {lesson.steps.map((_, i) => (
              <i key={i} className={i < step ? 'is-done' : i === step ? 'is-now' : ''} />
            ))}
          </span>
        </div>
        <p className="gf-coach-text" key={`${step}-${nudge?.n ?? 0}`} data-testid="coach-text">
          {complete ? (
            <>
              <strong>Lesson complete!</strong> {lesson.recap}
            </>
          ) : nudge ? (
            <span className="gf-coach-nudge">{nudge.text}</span>
          ) : (
            current!.text
          )}
        </p>
        <div className="gf-coach-btns">
          {complete && (
            <button className="gf-btn-primary" data-testid="lesson-next" onClick={onNext}>
              {isLast ? 'Finish' : 'Next Lesson →'}
            </button>
          )}
          {complete && onKeepPlaying && (
            <button className="gf-btn-secondary" data-testid="lesson-keep" onClick={onKeepPlaying}>
              Keep Playing
            </button>
          )}
          <button className="gf-btn-secondary" data-testid="lesson-replay" onClick={onReplay}>
            {complete ? 'Replay' : 'Restart'}
          </button>
          {!complete && (
            <button className="gf-btn-secondary" data-testid="lesson-exit" onClick={onExit}>
              Leave
            </button>
          )}
        </div>
      </section>
      {current && !quiet && <Beacons selectors={current.beacons} />}
    </>
  );
}
