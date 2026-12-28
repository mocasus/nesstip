import { useEffect, useState } from 'react';
import {
  DotPulse,
  DotWave,
  Grid,
  Hourglass,
  Infinity as InfinityLoader,
  LineSpinner,
  Mirage,
  Square,
  Trefoil,
  Waveform
} from 'ldrs/react';
import 'ldrs/react/DotPulse.css';
import 'ldrs/react/DotWave.css';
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
      return <DotWave size={size || 44} speed={sp(1.0)} color={color || '#f7ca14'} />;
    case 'minimal-editorial':
      return <LineSpinner size={size || 36} stroke="2.8" speed={sp(1)} color={color || '#0f172a'} />;
    case 'gacoan-warm':
      return <Hourglass size={size || 38} bgOpacity="0.14" speed={sp(1.65)} color={color || '#b45309'} />;
    case 'emerald-speed':
      return <Mirage size={size || 64} speed={sp(2.3)} color={color || '#065f46'} />;
    case 'blueprint-tech':
      return <Grid size={size || 42} speed={sp(1.4)} color={color || '#0284c7'} />;
    case 'sunset-banaran':
      return <InfinityLoader size={size || 56} stroke="4" strokeLength="0.18" bgOpacity="0.14" speed={sp(1.25)} color={color || '#e11d48'} />;
    case 'neo-brutal':
      return <Square size={size || 36} stroke="4.5" strokeLength="0.28" bgOpacity="0.12" speed={sp(1.2)} color={color || '#022638'} />;
    case 'aurora-glass':
      return <Trefoil size={size || 42} stroke="4" strokeLength="0.16" bgOpacity="0.12" speed={sp(1.4)} color={color || '#4f46e5'} />;
    case 'monochrome-ink':
      return <Waveform size={size || 34} stroke="3" speed={sp(1)} color={color || '#18181b'} />;
    case 'unnes-classic':
    default:
      return <DotPulse size={size || 40} speed={sp(1.1)} color={color || '#0a3566'} />;
  }
}

const CLEAN_BG_MAP = {
  'unnes-classic': 'bg-[#f8fafc]',
  'midnight-campus': 'bg-[#07192f]',
  'minimal-editorial': 'bg-white',
  'gacoan-warm': 'bg-[#fffcf5]',
  'emerald-speed': 'bg-[#f4fbf8]',
  'blueprint-tech': 'bg-[#f4f8fd]',
  'sunset-banaran': 'bg-[#fff8f9]',
  'neo-brutal': 'bg-[#fefce8]',
  'aurora-glass': 'bg-[#f7f8ff]',
  'monochrome-ink': 'bg-[#fafafa]'
};

export function LoadingScreen({
  settings = DEFAULT_LOADING_SETTINGS,
  compact = false,
  onClosePreview
}) {
  const cfg = normalizeLoadingSettings(settings);
  const theme = getLoadingTheme(cfg.theme);
  const isDark = theme.id === 'midnight-campus';
  const titleColor = isDark ? 'text-white' : 'text-[#022638]';
  const taglineColor = isDark ? 'text-slate-300/85' : 'text-slate-500';
  const statusColor = isDark ? 'text-slate-400' : 'text-slate-400';
  const barTrack = isDark ? 'bg-white/15' : 'bg-slate-200/85';
  const loaderColor = THEME_LOADER_COLORS[theme.id] || '#0a3566';
  const speedMult = cfg.speed === 'calm' ? 1.32 : cfg.speed === 'fast' ? 0.74 : 1;
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (compact) return undefined;
    const t = setTimeout(() => setSlow(true), 4500);
    return () => clearTimeout(t);
  }, [compact]);

  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden ${CLEAN_BG_MAP[theme.id] || 'bg-[#f8fafc]'} ${
        compact
          ? 'min-h-[240px] w-full rounded-2xl border border-slate-200 px-4 py-7'
          : 'min-h-[100dvh] w-full px-6'
      }`}
      role={compact ? 'region' : 'status'}
      aria-label={compact ? `Pratinjau tema loading ${theme.name}` : 'Memuat Nesstip'}
      onClick={onClosePreview ? () => onClosePreview() : undefined}
    >
      {onClosePreview && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClosePreview();
          }}
          className={`anim-press absolute right-4 top-4 z-30 rounded-full px-3.5 py-1.5 text-xs font-bold ${
            isDark
              ? 'border border-white/20 bg-white/10 text-white hover:bg-white/20'
              : 'border border-slate-200 bg-white text-[#022638] hover:bg-slate-50'
          }`}
        >
          Tutup preview
        </button>
      )}

      <div className="anim-fade relative z-10 flex flex-col items-center gap-4 text-center">
        <div className={`flex items-center justify-center ${compact ? 'min-h-[42px]' : 'min-h-[48px]'}`}>
          <LdrsLoader
            themeId={theme.id}
            speedMult={speedMult}
            size={
              theme.id === 'emerald-speed'
                ? compact ? 54 : 64
                : theme.id === 'sunset-banaran'
                  ? compact ? 48 : 56
                  : compact ? 36 : 42
            }
            color={loaderColor}
          />
        </div>

        <div className="flex flex-col items-center gap-1">
          <span className={`${compact ? 'text-[15px]' : 'text-[17px]'} font-extrabold tracking-[-0.025em] ${titleColor}`}>
            Nesstip
          </span>

          {cfg.tagline && (
            <p className={`text-[11px] font-medium ${taglineColor}`}>{cfg.tagline}</p>
          )}

          {cfg.show_bar && (
            <div className={`relative mt-2 h-[3px] ${compact ? 'w-32' : 'w-36'} overflow-hidden rounded-full ${barTrack}`} aria-hidden="true">
              <div
                className="anim-loader-sweep absolute inset-y-0 left-0 w-1/2 rounded-full"
                style={{ backgroundColor: loaderColor }}
              />
            </div>
          )}

          {cfg.show_route && cfg.status_text && (
            <span className={`mt-1.5 text-[11px] font-medium ${statusColor}`}>
              {cfg.status_text}
            </span>
          )}

          {slow && !compact && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="anim-fade mt-3 rounded-full border border-slate-300/80 bg-white/90 px-3.5 py-1.5 text-[11px] font-bold text-[#0a3566] shadow-xs hover:bg-white"
            >
              Agak lama? Ketuk untuk muat ulang
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
