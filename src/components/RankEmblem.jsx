/**
 * Crisp geometric rank crest inspired by Mobile Legends tiers.
 * Clean inline SVG (zero blurry images, scales razor-sharp from 28px to 64px).
 */
const TIER_PALETTE = {
  warrior: { outer: '#92542b', inner: '#d9935c', edge: '#f5cfa0', core: '#5c2d12', gem: '#fbbf24' },
  elite: { outer: '#475569', inner: '#94a3b8', edge: '#e2e8f0', core: '#1e293b', gem: '#38bdf8' },
  master: { outer: '#9a6b00', inner: '#f59e0b', edge: '#fef08a', core: '#451a03', gem: '#fde047' },
  grandmaster: { outer: '#0e4f78', inner: '#0ea5e9', edge: '#bae6fd', core: '#082f49', gem: '#f7ca14' },
  epic: { outer: '#065f46', inner: '#10b981', edge: '#a7f3d0', core: '#022c22', gem: '#fde047' },
  legend: { outer: '#9a3412', inner: '#f59e0b', edge: '#fef3c7', core: '#431407', gem: '#ef4444' },
  mythic: { outer: '#581c87', inner: '#a855f7', edge: '#fde047', core: '#2e1065', gem: '#f7ca14' },
  honor: { outer: '#1d4ed8', inner: '#38bdf8', edge: '#fef08a', core: '#0c2461', gem: '#fde047' },
  glory: { outer: '#881337', inner: '#f43f5e', edge: '#fde047', core: '#3b0718', gem: '#fde047' }
};

export function RankEmblem({ tierId = 'warrior', size = 'md', className = '' }) {
  const p = TIER_PALETTE[tierId] || TIER_PALETTE.warrior;
  const px = size === 'sm' ? 36 : size === 'lg' ? 60 : 48;
  const isHigh = tierId === 'mythic' || tierId === 'honor' || tierId === 'glory' || tierId === 'legend';
  const isSupreme = tierId === 'glory' || tierId === 'honor' || tierId === 'mythic';

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {/* Outer wings for Epic+ */}
      {(tierId === 'epic' || isHigh) && (
        <path
          d={
            isSupreme
              ? 'M8 22L2 14L14 17L19 10L23 20H41L45 10L50 17L62 14L56 22L59 35L47 41L32 58L17 41L5 35L8 22Z'
              : 'M10 24L4 17L16 20L20 26H44L48 20L60 17L54 24L56 35L46 41L32 56L18 41L8 35L10 24Z'
          }
          fill={p.edge}
          fillOpacity="0.9"
        />
      )}

      {/* Main Shield Base */}
      <path
        d="M32 7L51 15L48 39L32 56L16 39L13 15L32 7Z"
        fill={p.outer}
        stroke={p.edge}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />

      {/* Inner Bevel */}
      <path
        d="M32 13L45 18.5L43 36.5L32 49L21 36.5L19 18.5L32 13Z"
        fill={p.inner}
      />

      {/* Center Dark Plate */}
      <path
        d="M32 19L40 23L38.5 34.5L32 42L25.5 34.5L24 23L32 19Z"
        fill={p.core}
      />

      {/* Diamond Core Gem */}
      <path
        d="M32 23L37.5 30L32 37L26.5 30L32 23Z"
        fill={p.gem}
        stroke={p.edge}
        strokeWidth="1"
      />
      {/* Highlight */}
      <path d="M32 25L35 29.5L32 30.5L29 29.5L32 25Z" fill="#ffffff" fillOpacity="0.55" />

      {/* Top Crown Peak for Mythic+ */}
      {isSupreme && (
        <path
          d="M24 11L28 4L32 9L36 4L40 11L32 13L24 11Z"
          fill="#f7ca14"
          stroke="#fef9c3"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}
