import { DEFAULT_LOADING_SETTINGS, getLoadingTheme, normalizeLoadingSettings } from '../data/loadingThemes';

export function LoadingScreen({
  settings = DEFAULT_LOADING_SETTINGS,
  compact = false,
  onClosePreview
}) {
  const cfg = normalizeLoadingSettings(settings);
  const theme = getLoadingTheme(cfg.theme);

  const outerSize = compact ? 'h-16 w-16' : 'h-20 w-20';
  const tileSize = compact ? 'h-13 w-13' : 'h-16 w-16';
  const logoSize = compact ? 'h-8 w-8' : 'h-10 w-10';

  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden ${theme.bgClass} ${
        compact
          ? 'min-h-[240px] w-full rounded-2xl border border-slate-200/80 px-4 py-6'
          : 'min-h-screen w-full px-6'
      }`}
      role={compact ? 'region' : 'status'}
      aria-label={compact ? `Pratinjau tema loading ${theme.name}` : 'Memuat Nesstip'}
      onClick={onClosePreview ? () => onClosePreview() : undefined}
    >
      {theme.overlayStyle && theme.overlayStyle !== 'none' && (
        <div
          className="pointer-events-none absolute inset-0"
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
          className="anim-press absolute right-4 top-4 z-30 rounded-full border border-white/25 bg-black/45 px-3.5 py-1.5 text-xs font-extrabold text-white backdrop-blur-sm hover:bg-black/65"
        >
          Tutup preview
        </button>
      )}

      <div className="relative z-10 flex flex-col items-center text-center">
        {/* Emblem centerpiece with theme-specific GPU-only motion */}
        <div className={`relative flex items-center justify-center ${outerSize}`}>
          {theme.variant === 'radar' && (
            <>
              <span className={`radar-ring ${theme.ring1Class}`} aria-hidden="true" />
              <span className={`radar-ring radar-ring-delay ${theme.ring2Class}`} aria-hidden="true" />
            </>
          )}
          {theme.variant === 'orbit' && (
            <>
              <span
                className={`splash-orbit-ring pointer-events-none absolute -inset-1.5 border border-dashed ${theme.ring1Class}`}
                aria-hidden="true"
              />
              <span className={`radar-ring ${theme.ring2Class}`} aria-hidden="true" />
            </>
          )}
          {theme.variant === 'square' && (
            <>
              <span
                className={`splash-orbit-ring pointer-events-none absolute -inset-1 border ${theme.ring1Class}`}
                style={{ animationDuration: '9s' }}
                aria-hidden="true"
              />
              <span className={`radar-ring ${theme.ring2Class}`} aria-hidden="true" />
            </>
          )}
          {theme.variant === 'calm' && (
            <span
              className={`pointer-events-none absolute inset-0 border ${theme.ring1Class} opacity-60`}
              aria-hidden="true"
            />
          )}

          <div
            className={`anim-splash-emblem relative z-10 flex items-center justify-center ${tileSize} ${theme.tileClass}`}
          >
            <img
              src="/logo-unnes-emblem.png"
              alt="Logo Nesstip UNNES"
              className={`${logoSize} object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.2)]`}
            />
          </div>
        </div>

        {/* Wordmark lockup */}
        <div className={`anim-splash-word flex flex-col items-center ${compact ? 'mt-3.5' : 'mt-5'}`}>
          <div className="flex items-center gap-1.5">
            <span className={`${compact ? 'text-lg' : 'text-[22px]'} font-extrabold tracking-[-0.035em] ${theme.titleClass}`}>
              Nesstip
            </span>
            <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide ${theme.badgeClass}`}>
              UNNES
            </span>
          </div>
          {cfg.tagline && (
            <p className={`mt-1 text-[11px] font-semibold ${theme.taglineClass}`}>
              {cfg.tagline}
            </p>
          )}
        </div>

        {/* Route A -> B animated sweep track */}
        {cfg.show_route && (
          <div
            className={`anim-splash-word flex items-center gap-2 ${compact ? 'mt-4 w-36' : 'mt-6 w-48'}`}
            aria-hidden="true"
          >
            <span
              className={`splash-dot-a flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px] font-extrabold shadow-sm ${theme.dotAClass}`}
            >
              A
            </span>
            <span className={`relative h-1.5 flex-1 overflow-hidden rounded-full ${theme.trackClass}`}>
              <span
                className="splash-route-sweep-bar absolute inset-y-0 left-0 w-2/5 rounded-full"
                style={{ background: theme.sweepStyle }}
              />
            </span>
            <span
              className={`splash-dot-b flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px] font-extrabold shadow-sm ${theme.dotBClass}`}
            >
              B
            </span>
          </div>
        )}

        {cfg.status_text && (
          <span className={`anim-splash-word mt-3 text-[11px] font-bold tracking-wide ${theme.statusClass}`}>
            {cfg.status_text}
          </span>
        )}
      </div>
    </div>
  );
}
