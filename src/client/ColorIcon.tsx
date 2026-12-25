import type { CardColor } from '../data/cards.ts';

export const COLOR_PALETTE: Record<
  CardColor,
  { main: string; light: string; dark: string; ink: string; label: string }
> = {
  Blue: { main: '#2563eb', light: '#38bdf8', dark: '#172554', ink: '#dbeafe', label: 'BLUE' },
  Green: { main: '#16a34a', light: '#4ade80', dark: '#052e16', ink: '#dcfce7', label: 'GREEN' },
  Red: { main: '#dc2626', light: '#fb7185', dark: '#450a0a', ink: '#fee2e2', label: 'RED' },
  White: { main: '#e2e8f0', light: '#ffffff', dark: '#334155', ink: '#0f172a', label: 'WHITE' },
  Purple: { main: '#9333ea', light: '#c084fc', dark: '#3b0764', ink: '#f3e8ff', label: 'PURPLE' },
};

export function ColorIcon({ color, size = 18 }: { color: CardColor; size?: number }) {
  const pal = COLOR_PALETTE[color];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}
    >
      <polygon
        points="12,1.5 21.5,7 21.5,17 12,22.5 2.5,17 2.5,7"
        fill={pal.main}
        stroke="#050811"
        strokeWidth="2"
      />
      {color === 'Blue' && <polygon points="12,5 15,11 12,19 9,11" fill="#facc15" />}
      {color === 'Green' && <polygon points="12,5 18,16 12,13 6,16" fill="#fef08a" />}
      {color === 'Red' && <polygon points="6,17 14,5 18,9 10,19" fill="#fde047" />}
      {color === 'White' && <polygon points="4,9 12,13 20,9 17,15 12,12 7,15" fill="#0f172a" />}
      {color === 'Purple' && <circle cx="12" cy="12" r="4.5" fill="#f0abfc" stroke="#050811" strokeWidth="1.5" />}
    </svg>
  );
}
