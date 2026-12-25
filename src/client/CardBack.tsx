// Unmistakable cel-shaded Gundam Forge mecha card back (enemy hand, deck stack, shields)
export function CardBack({
  size = 'sm',
  className = '',
}: {
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}) {
  return (
    <div className={`gf-card-back gf-card-back-${size} ${className}`.trim()} aria-hidden="true">
      <svg viewBox="0 0 50 70" className="gf-card-back-svg" focusable="false">
        <defs>
          <linearGradient id="gfCbBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1e3a8a" />
            <stop offset="50%" stopColor="#0f172a" />
            <stop offset="100%" stopColor="#172554" />
          </linearGradient>
        </defs>
        <rect x="1.5" y="1.5" width="47" height="67" rx="3.5" fill="url(#gfCbBg)" stroke="#facc15" strokeWidth="2.4" />
        <rect x="5" y="5" width="40" height="60" rx="2" fill="none" stroke="#38bdf8" strokeWidth="1" strokeOpacity="0.65" />
        {/* Diagonal mecha armor panel lines */}
        <path d="M5 18 L18 5 M32 5 L45 18 M5 52 L18 65 M32 65 L45 52" stroke="#38bdf8" strokeWidth="1.2" strokeOpacity="0.5" />
        {/* Central Orbital Diamond */}
        <polygon points="25,17 38,35 25,53 12,35" fill="#0b1224" stroke="#facc15" strokeWidth="1.8" />
        {/* Iconic Golden V-Fin Emblem */}
        <polygon points="15,28 25,38 35,28 32,39 25,35 18,39" fill="#facc15" />
        <polygon points="22,36 25,44 28,36" fill="#ef4444" />
        {/* Corner tech rivets */}
        <circle cx="9" cy="9" r="1.4" fill="#facc15" />
        <circle cx="41" cy="9" r="1.4" fill="#facc15" />
        <circle cx="9" cy="61" r="1.4" fill="#facc15" />
        <circle cx="41" cy="61" r="1.4" fill="#facc15" />
      </svg>
    </div>
  );
}
