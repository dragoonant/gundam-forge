import { CARDS } from '../data/cards.ts';
import { TOKENS } from '../data/tokens.ts';
import { getCardArtUrl } from './artManifest.ts';
import { CardBack } from './CardBack.tsx';
import { COLOR_PALETTE } from './ColorIcon.tsx';

/** Light thrown onto one half of the board: strong and faction-colored for a deployed Base, alarm red once it is gone. */
function baseLight(baseId: string | null): { state: 'live' | 'standard' | 'lost'; color: string; art: string | null } {
  if (!baseId) return { state: 'lost', color: '#ef4444', art: null };
  const def = CARDS[baseId];
  if (!def) return { state: 'standard', color: '#64748b', art: null };
  return { state: 'live', color: COLOR_PALETTE[def.color].light, art: getCardArtUrl(baseId) };
}

/** Playmat picture plus the lighting that each side's Base casts over it (Rule 39). Purely decorative. */
export function ArenaBackdrop({
  playmatUrl,
  myBaseId,
  oppBaseId,
}: {
  playmatUrl: string | null | undefined;
  myBaseId: string | null;
  oppBaseId: string | null;
}) {
  return (
    <div className="gf-backdrop" aria-hidden="true">
      {playmatUrl && <img className="gf-playmat" data-testid="playmat" src={playmatUrl} alt="" draggable={false} />}
      {(
        [
          ['opp', oppBaseId],
          ['my', myBaseId],
        ] as const
      ).map(([side, id]) => {
        const light = baseLight(id);
        return (
          <div
            key={`${side}-${id ?? 'none'}`}
            className={`gf-atmo gf-atmo-${side} is-${light.state}`}
            data-testid={`atmo-${side}`}
            data-atmo={light.state}
            style={{ ['--atmo' as string]: light.color }}
          >
            {light.art && <img className="gf-atmo-art" src={light.art} alt="" draggable={false} />}
            <div className="gf-atmo-wash" />
            {light.state === 'live' && <div className="gf-atmo-beams" />}
          </div>
        );
      })}
      <div className="gf-backdrop-shade" />
    </div>
  );
}

/** A pile drawn as a real stack: the more cards it holds, the thicker its edge. */
export function PileStack({
  kind,
  label,
  count,
  topCardId,
  zone,
  foe = false,
  onOpen,
}: {
  kind: 'deck' | 'trash' | 'exile';
  label: string;
  count: number;
  topCardId?: string;
  zone?: string;
  foe?: boolean;
  onOpen: () => void;
}) {
  const layers = count <= 1 ? 0 : Math.min(9, 1 + Math.floor(count / 5));
  const art = topCardId ? getCardArtUrl(topCardId) : null;
  const topName = topCardId ? CARDS[topCardId]?.name ?? TOKENS[topCardId]?.name : undefined;
  return (
    <button
      type="button"
      className={`gf-pile-btn is-${kind} ${count === 0 ? 'is-empty' : ''} ${foe ? 'is-foe' : ''}`}
      data-board-zone={zone}
      aria-label={`${foe ? 'FOE ' : ''}${label}: ${count} cards${topName ? `, top card ${topName}` : ''}`}
      onClick={onOpen}
    >
      <span className="gf-pile-stack" style={{ ['--layers' as string]: layers }}>
        <span className="gf-pile-edge" />
        <span className="gf-pile-face">
          {count === 0 ? null : kind === 'deck' ? (
            <CardBack size="md" />
          ) : art ? (
            <img src={art} alt="" draggable={false} />
          ) : (
            <span className="gf-pile-blank" />
          )}
        </span>
        <strong className="gf-pile-num">{count}</strong>
      </span>
      <span className="gf-pile-label">{label}</span>
    </button>
  );
}

/** The throttle grip of the end-turn lever. */
export function LeverHandle() {
  return (
    <span className="gf-lever-throttle" aria-hidden="true">
      <span className="gf-lever-slot" />
      <span className="gf-lever-grip" />
    </span>
  );
}
