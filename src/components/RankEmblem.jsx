import { useId } from 'react';

/**
 * Polished metallic geometric rank emblems inspired by Mobile Legends tiers.
 * Uses unique gradient IDs via useId() so multiple emblems coexist cleanly on one page.
 */
const TIER_META = {
  warrior: {
    frameA: '#c98856',
    frameB: '#6e3819',
    plateA: '#8b4e27',
    plateB: '#44200c',
    edge: '#f6d5aa',
    gemA: '#fde68a',
    gemB: '#b45309',
    wingA: '#b87643',
    wingB: '#6e3819',
    glow: 'rgba(217,147,92,0.35)'
  },
  elite: {
    frameA: '#e2e8f0',
    frameB: '#475569',
    plateA: '#64748b',
    plateB: '#1e293b',
    edge: '#f8fafc',
    gemA: '#7dd3fc',
    gemB: '#0284c7',
    wingA: '#cbd5e1',
    wingB: '#475569',
    glow: 'rgba(148,163,184,0.4)'
  },
  master: {
    frameA: '#fde68a',
    frameB: '#92400e',
    plateA: '#d97706',
    plateB: '#582803',
    edge: '#fef3c7',
    gemA: '#fef08a',
    gemB: '#d97706',
    wingA: '#fbbf24',
    wingB: '#92400e',
    glow: 'rgba(245,158,11,0.45)'
  },
  grandmaster: {
    frameA: '#bae6fd',
    frameB: '#0369a1',
    plateA: '#0284c7',
    plateB: '#082f49',
    edge: '#e0f2fe',
    gemA: '#fde047',
    gemB: '#ca8a04',
    wingA: '#38bdf8',
    wingB: '#0369a1',
    glow: 'rgba(14,165,233,0.48)'
  },
  epic: {
    frameA: '#a7f3d0',
    frameB: '#047857',
    plateA: '#059669',
    plateB: '#022c22',
    edge: '#ecfdf5',
    gemA: '#fef08a',
    gemB: '#10b981',
    wingA: '#34d399',
    wingB: '#065f46',
    glow: 'rgba(16,185,129,0.5)'
  },
  legend: {
    frameA: '#fef08a',
    frameB: '#b45309',
    plateA: '#ea580c',
    plateB: '#431407',
    edge: '#fffbeb',
    gemA: '#fca5a5',
    gemB: '#dc2626',
    wingA: '#fbbf24',
    wingB: '#9a3412',
    glow: 'rgba(245,158,11,0.55)'
  },
  mythic: {
    frameA: '#fef08a',
    frameB: '#7e22ce',
    plateA: '#9333ea',
    plateB: '#2e1065',
    edge: '#fae8ff',
    gemA: '#fef08a',
    gemB: '#c026d3',
    wingA: '#d8b4fe',
    wingB: '#6b21a8',
    glow: 'rgba(168,85,247,0.55)'
  },
  honor: {
    frameA: '#fef08a',
    frameB: '#1d4ed8',
    plateA: '#0ea5e9',
    plateB: '#0c2461',
    edge: '#e0f2fe',
    gemA: '#fef9c3',
    gemB: '#2563eb',
    wingA: '#7dd3fc',
    wingB: '#1e40af',
    glow: 'rgba(56,189,248,0.6)'
  },
  glory: {
    frameA: '#fef08a',
    frameB: '#be123c',
    plateA: '#f43f5e',
    plateB: '#3b0718',
    edge: '#fef9c3',
    gemA: '#fef08a',
    gemB: '#e11d48',
    wingA: '#fde047',
    wingB: '#9f1239',
    glow: 'rgba(244,63,94,0.65)'
  }
};

export function RankEmblem({ tierId = 'warrior', size = 'md', className = '' }) {
  const uid = useId().replace(/:/g, '');
  const m = TIER_META[tierId] || TIER_META.warrior;
  const px = size === 'sm' ? 36 : size === 'lg' ? 62 : 48;

  const hasSideWings = tierId !== 'warrior' && tierId !== 'elite';
  const hasFullWings = tierId === 'epic' || tierId === 'legend' || tierId === 'mythic' || tierId === 'honor' || tierId === 'glory';
  const hasCrown = tierId === 'legend' || tierId === 'mythic' || tierId === 'honor' || tierId === 'glory';
  const hasHalo = tierId === 'honor' || tierId === 'glory';

  const gFrame = `re-fr-${uid}`;
  const gPlate = `re-pl-${uid}`;
  const gGem = `re-gm-${uid}`;
  const gWing = `re-wg-${uid}`;

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      style={{ filter: size === 'sm' ? undefined : `drop-shadow(0 3px 6px ${m.glow})` }}
    >
      <defs>
        <linearGradient id={gFrame} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={m.frameA} />
          <stop offset="55%" stopColor={m.edge} />
          <stop offset="100%" stopColor={m.frameB} />
        </linearGradient>
        <linearGradient id={gPlate} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={m.plateA} />
          <stop offset="100%" stopColor={m.plateB} />
        </linearGradient>
        <radialGradient id={gGem} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="35%" stopColor={m.gemA} />
          <stop offset="100%" stopColor={m.gemB} />
        </radialGradient>
        <linearGradient id={gWing} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={m.wingA} />
          <stop offset="100%" stopColor={m.wingB} />
        </linearGradient>
      </defs>

      {/* Halo ring for Mythical Honor & Glory */}
      {hasHalo && (
        <circle
          cx="32"
          cy="31"
          r="25"
          stroke={m.frameA}
          strokeWidth="1.6"
          strokeOpacity="0.65"
          strokeDasharray={tierId === 'glory' ? 'none' : '4 3'}
        />
      )}

      {/* Sculpted Side Wings (Master+) */}
      {hasSideWings && (
        <>
          <path
            d={
              hasFullWings
                ? 'M18 22L2 14L8 25L3 30L14 33L7 40L21 41L23 26L18 22Z'
                : 'M19 25L7 20L12 29L9 34L20 38L22 28L19 25Z'
            }
            fill={`url(#${gWing})`}
            stroke={m.edge}
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          <path
            d={
              hasFullWings
                ? 'M46 22L62 14L56 25L61 30L50 33L57 40L43 41L41 26L46 22Z'
                : 'M45 25L57 20L52 29L55 34L44 38L42 28L45 25Z'
            }
            fill={`url(#${gWing})`}
            stroke={m.edge}
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
        </>
      )}

      {/* Upper Crown / Horns (Legend+) */}
      {hasCrown && (
        <path
          d={
            tierId === 'glory'
              ? 'M19 16L16 6L26 12L32 2L38 12L48 6L45 16L32 13L19 16Z'
              : 'M21 16L20 8L27 12L32 4L37 12L44 8L43 16L32 13L21 16Z'
          }
          fill={`url(#${gFrame})`}
          stroke={m.plateB}
          strokeWidth="1"
          strokeLinejoin="round"
        />
      )}

      {/* Outer Metallic Shield Frame */}
      <path
        d="M32 9L50 17L47.5 39.5L32 56L16.5 39.5L14 17L32 9Z"
        fill={`url(#${gFrame})`}
        stroke={m.plateB}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />

      {/* Inner Bevel Split (left bright / right deep facet for 3D chisel look) */}
      <path d="M32 13L46 19.5L44 37.5L32 51L20 37.5L18 19.5L32 13Z" fill={`url(#${gPlate})`} />
      <path d="M32 13L46 19.5L44 37.5L32 51V13Z" fill="#000000" fillOpacity="0.16" />
      <path d="M32 13L18 19.5L20 37.5L32 51V13Z" fill="#ffffff" fillOpacity="0.1" />

      {/* Center Facet Frame */}
      <path
        d="M32 19L41 24L39.5 35L32 43L24.5 35L23 24L32 19Z"
        fill={m.plateB}
        stroke={m.edge}
        strokeWidth="1.1"
        strokeOpacity="0.85"
      />

      {/* Tier-specific Center Mark */}
      {tierId === 'warrior' ? (
        <path
          d="M26 29L32 35L38 29M26 24L32 30L38 24"
          stroke={m.gemA}
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : tierId === 'elite' ? (
        <>
          <path d="M27 25L32 22L37 25L35 34L32 37L29 34L27 25Z" fill={`url(#${gGem})`} />
          <path d="M26 37L32 41L38 37" stroke={m.edge} strokeWidth="2" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path
            d="M32 22L38.2 30.5L32 39L25.8 30.5L32 22Z"
            fill={`url(#${gGem})`}
            stroke={m.edge}
            strokeWidth="0.9"
          />
          <path d="M32 22L35.2 30.5L32 32L28.8 30.5L32 22Z" fill="#ffffff" fillOpacity="0.5" />
          <path d="M32 39L35.2 30.5L32 32L28.8 30.5L32 39Z" fill="#000000" fillOpacity="0.18" />
        </>
      )}

      {/* Lower Ribbon Accent for Legend+ */}
      {tierId === 'glory' || tierId === 'honor' || tierId === 'mythic' ? (
        <path
          d="M22 52L32 58L42 52L39 48L32 53L25 48L22 52Z"
          fill={`url(#${gFrame})`}
          stroke={m.plateB}
          strokeWidth="0.8"
          strokeLinejoin="round"
        />
      ) : null}

      {/* Top Specular Glint */}
      <circle cx="32" cy="14" r="1.4" fill="#ffffff" fillOpacity="0.9" />
    </svg>
  );
}
