import {
  Grid,
  Hourglass,
  Infinity as InfinityLoader,
  LineSpinner,
  Mirage,
  Ring2,
  Spiral,
  Square,
  Trefoil,
  Waveform
} from 'ldrs/react';
import 'ldrs/react/Ring2.css';
import 'ldrs/react/Spiral.css';
import 'ldrs/react/LineSpinner.css';
import 'ldrs/react/Hourglass.css';
import 'ldrs/react/Mirage.css';
import 'ldrs/react/Grid.css';
import 'ldrs/react/Infinity.css';
import 'ldrs/react/Square.css';
import 'ldrs/react/Trefoil.css';
import 'ldrs/react/Waveform.css';
import { DEFAULT_LOADING_SETTINGS, getLoadingTheme, normalizeLoadingSettings } from '../data/loadingThemes';

export const THEME_LOADER_COLORS = {
  'unnes-classic': '#0a3566',
  'midnight-campus': '#f7ca14',
  'minimal-editorial': '#0f172a',
  'gacoan-warm': '#b45309',
  'emerald-speed': '#065f46',
  'blueprint-tech': '#0284c7',
  'sunset-banaran': '#e11d48',
  'neo-brutal': '#022638',
  'aurora-glass': '#4f46e5',
  'monochrome-ink': '#18181b'
};

export function LdrsLoader({ themeId, size, color, speedMult = 1 }) {
  const sp = (base) => String(Math.max(0.45, Math.min(3.5, Number((base * speedMult).toFixed(2)))));
  switch (themeId) {
    case 'midnight-campus':
      return <Spiral size={size || 46} speed={sp(0.95)} color={color || '#f7ca14'} />;
    case 'minimal-editorial':
      return <LineSpinner size={size || 40} stroke="3" speed={sp(1)} color={color || '#0f172a'} />;
    case 'gacoan-warm':
      return <Hourglass size={size || 44} bgOpacity="0.15" speed={sp(1.75)} color={color || '#b45309'} />;
    case 'emerald-speed':
      return <Mirage size={size || 72} speed={sp(2.4)} color={color || '#065f46'} />;
    case 'blueprint-tech':
      return <Grid size={size || 48} speed={sp(1.45)} color={color || '#0284c7'} />;
    case 'sunset-banaran':
      return <InfinityLoader size={size || 62} stroke="4.5" strokeLength="0.18" bgOpacity="0.14" speed={sp(1.3)} color={color || '#e11d48'} />;
    case 'neo-brutal':
      return <Square size={size || 40} stroke="5" strokeLength="0.28" bgOpacity="0.14" speed={sp(1.2)} color={color || '#022638'} />;
    case 'aurora-glass':
      return <Trefoil size={size || 46} stroke="4.5" strokeLength="0.16" bgOpacity="0.12" speed={sp(1.45)} color={color || '#4f46e5'} />;
    case 'monochrome-ink':
      return <Waveform size={size || 38} stroke="3.5" speed={sp(1)} color={color || '#18181b'} />;
    case 'unnes-classic':
    default:
      return <Ring2 size={size || 44} stroke="4.5" strokeLength="0.28" bgOpacity="0.12" speed={sp(0.9)} color={color || '#0a3566'} />;
  }
}

export function LoadingScreen({
  settings = DEFAULT_LOADING_SETTINGS,
  compact = false,
  onClosePreview
}) {
  const cfg = normalizeLoadingSettings(settings);
  const theme = getLoadingTheme(cfg.theme);
  const isDark = theme.id === 'midnight-campus';

  const bgMap = {
    'unnes-classic': 'bg-[#f8fafc]',
    'midnight-campus': 'bg-[#041a33]',
    'minimal-editorial': 'bg-white',
    'gacoan-warm': 'bg-[#fffaf0]',
    'emerald-speed': 'bg-[#ecfdf5]',
    'blueprint-tech': 'bg-[#f0f6fc] splash-bg-blueprint',
    'sunset-banaran': 'bg-[linear-gradient(160deg,#fff1f2_0%,#fff7ed_55%,#fefce8_100%)]',
    'neo-brutal': 'bg-[#fefce8]',
    'aurora-glass': 'bg-[linear-gradient(140deg,#eef2ff_0%,#f0fdfa_52%,#f8fafc_100%)]',
    'monochrome-ink': 'bg-[#fafafa]'
  };

  const loaderColorMap = {
    'unnes-classic': '#0a3566',
    'midnight-campus': '#f7ca14',
    'minimal-editorial': '#0f172a',
    'gacoan-warm': '#b45309',
    'emerald-speed': '#065f46',
    'blueprint-tech': '#0284c7',
    'sunset-banaran': '#e11d48',
    'neo-brutal': '#022638',
    'aurora-glass': '#4f46e5',
    'monochrome-ink': '#18181b'
  };

  const titleColor = theme.titleClass || (isDark ? 'text-white' : 'text-[#022638]');
  const taglineColor = theme.taglineClass || (isDark ? 'text-slate-300' : 'text-slate-500');
  const statusColor = theme.statusClass || (isDark ? 'text-sky-200/75' : 'text-slate-400');
  const speedMult = cfg.speed === 'calm' ? 1.32 : cfg.speed === 'fast' ? 0.74 : 1;

  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden ${theme.bgClass || bgMap[theme.id] || 'bg-[#f8fafc]'} ${
        compact
          ? 'min-h-[260px] w-full rounded-2xl border border-slate-200/80 px-4 py-7'
          : 'min-h-screen w-full px-6'
      }`}
      role={compact ? 'region' : 'status'}
      aria-label={compact ? `Pratinjau tema loading ${theme.name}` : 'Memuat Nesstip'}
      onClick={onClosePreview ? () => onClosePreview() : undefined}
    >
      {/* Ambient radial theme glow + soft breathing halo */}
      {theme.overlayStyle && theme.overlayStyle !== 'none' && (
        <div
          className="pointer-events-none absolute inset-0 anim-loader-breathe"
          style={{ background: theme.overlayStyle }}
          aria-hidden="true"
        />
      )}

      {onClosePreview && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClosePreview();
          }}
          className={`anim-press absolute right-4 top-4 z-30 rounded-full px-3.5 py-1.5 text-xs font-extrabold backdrop-blur-sm ${
            isDark
              ? 'border border-white/25 bg-black/45 text-white hover:bg-black/65'
              : 'border border-slate-300 bg-white/90 text-[#022638] hover:bg-white'
          }`}
        >
          Tutup preview
        </button>
      )}

      <div className="anim-panel relative z-10 flex flex-col items-center gap-5 text-center">
        {/* Authentic LDRS library animation with subtle soft halo */}
        <div className="relative flex items-center justify-center">
          <span
            className={`pointer-events-none absolute h-20 w-20 rounded-full opacity-35 anim-loader-halo ${theme.ring1Class || ''} border`}
            aria-hidden="true"
          />
          <div
            className={`relative flex items-center justify-center ${
              compact ? 'min-h-[58px] min-w-[58px]' : 'min-h-[68px] min-w-[68px]'
            }`}
          >
            <LdrsLoader
              themeId={theme.id}
              speedMult={speedMult}
              size={
                theme.id === 'emerald-speed'
                  ? compact ? 64 : 82
                  : theme.id === 'sunset-banaran'
                    ? compact ? 54 : 68
                    : theme.id === 'neo-brutal'
                      ? compact ? 36 : 44
                      : compact ? 44 : 52
              }
              color={loaderColorMap[theme.id]}
            />
          </div>
        </div>

        {/* Calm minimal brand lockup */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-2">
            <img
              src="/logo-unnes-emblem.png"
              alt="Logo Nesstip UNNES"
              className={`${compact ? 'h-5 w-5' : 'h-6 w-6'} object-contain`}
            />
            <span className={`${compact ? 'text-base' : 'text-lg'} font-extrabold tracking-[-0.03em] ${titleColor}`}>
              Nesstip
            </span>
            <span className={`rounded-md px-1.5 py-0.5 text-[9px] font-extrabold leading-none ${theme.badgeClass || 'bg-[#f7ca14] text-[#022638]'}`}>
              UNNES
            </span>
          </div>

          {cfg.tagline && (
            <p className={`text-[11px] font-medium ${taglineColor}`}>{cfg.tagline}</p>
          )}

          {/* Smooth indeterminate theme sweep bar */}
          {cfg.show_bar && (
            <div className={`relative mt-1 h-1 ${compact ? 'w-36' : 'w-44'} overflow-hidden rounded-full ${theme.trackClass || 'bg-slate-200'}`} aria-hidden="true">
              <div
                className="anim-loader-sweep absolute inset-y-0 left-0 w-1/2 rounded-full"
                style={{ background: theme.sweepStyle }}
              />
            </div>
          )}

          {cfg.show_route && cfg.status_text && (
            <span className={`mt-1 text-[11px] font-semibold tracking-wide ${statusColor}`}>
              {cfg.status_text}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
