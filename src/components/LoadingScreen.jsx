import { Bike, ShoppingBag } from 'lucide-react';
import { DEFAULT_LOADING_SETTINGS, getLoadingTheme, normalizeLoadingSettings } from '../data/loadingThemes';

function CloseBtn({ onClosePreview, dark = false }) {
  if (!onClosePreview) return null;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClosePreview();
      }}
      className={`anim-press absolute right-4 top-4 z-30 rounded-full px-3.5 py-1.5 text-xs font-extrabold backdrop-blur-sm ${
        dark
          ? 'border border-slate-300 bg-white/85 text-[#022638] hover:bg-white'
          : 'border border-white/25 bg-black/45 text-white hover:bg-black/65'
      }`}
    >
      Tutup preview
    </button>
  );
}

export function LoadingScreen({
  settings = DEFAULT_LOADING_SETTINGS,
  compact = false,
  onClosePreview
}) {
  const cfg = normalizeLoadingSettings(settings);
  const theme = getLoadingTheme(cfg.theme);

  const shellCls = `relative flex flex-col items-center justify-center overflow-hidden ${
    compact
      ? 'min-h-[250px] w-full rounded-2xl border border-slate-200/80 px-4 py-6'
      : 'min-h-screen w-full px-6'
  }`;

  const wrapClick = onClosePreview ? () => onClosePreview() : undefined;

  // 2. Malam Sekaran — Starfield + sleek horizontal glass dock
  if (theme.id === 'midnight-campus') {
    const stars = [
      { l: '12%', t: '18%', d: '0s', s: 'h-1.5 w-1.5' },
      { l: '26%', t: '32%', d: '0.6s', s: 'h-1 w-1' },
      { l: '78%', t: '20%', d: '0.3s', s: 'h-1.5 w-1.5' },
      { l: '86%', t: '44%', d: '1.1s', s: 'h-1 w-1' },
      { l: '18%', t: '72%', d: '0.9s', s: 'h-1 w-1' },
      { l: '72%', t: '78%', d: '0.4s', s: 'h-1.5 w-1.5' }
    ];
    return (
      <div
        className={`${shellCls} bg-[#041a33] bg-grid-hero`}
        role={compact ? 'region' : 'status'}
        aria-label={compact ? `Pratinjau ${theme.name}` : 'Memuat Nesstip'}
        onClick={wrapClick}
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 40%, rgba(247,202,20,0.18), transparent 48%), radial-gradient(circle at 75% 75%, rgba(56,189,248,0.16), transparent 52%)'
          }}
          aria-hidden="true"
        />
        {stars.map((st, idx) => (
          <span
            key={idx}
            className={`anim-star-twinkle pointer-events-none absolute rounded-full bg-[#f7ca14] ${st.s}`}
            style={{ left: st.l, top: st.t, animationDelay: st.d }}
            aria-hidden="true"
          />
        ))}
        <CloseBtn onClosePreview={onClosePreview} />

        <div className="relative z-10 flex w-full max-w-[300px] flex-col gap-3 rounded-3xl border border-white/15 bg-white/[0.07] p-4 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.75)] backdrop-blur-md">
          <div className="flex items-center gap-3.5">
            <div className="relative flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-[#0a3566] ring-1 ring-[#f7ca14]/45">
              <img src="/logo-unnes-emblem.png" alt="Logo Nesstip" className="h-8 w-8 object-contain" />
            </div>
            <div className="min-w-0 flex-1 text-left">
              <div className="flex items-center gap-1.5">
                <span className="text-lg font-extrabold tracking-tight text-white">Nesstip</span>
                <span className="rounded bg-[#f7ca14] px-1.5 py-0.5 text-[9px] font-extrabold text-[#022638]">
                  MALAM
                </span>
              </div>
              {cfg.tagline && (
                <p className="truncate text-[11px] font-medium text-sky-100/75">{cfg.tagline}</p>
              )}
            </div>
          </div>

          {cfg.show_route && (
            <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/10" aria-hidden="true">
              <span
                className="splash-route-sweep-bar absolute inset-y-0 left-0 w-1/2 rounded-full"
                style={{ background: 'linear-gradient(90deg, transparent, #f7ca14 48%, #38bdf8 86%, transparent)' }}
              />
            </div>
          )}

          <div className="flex items-center justify-between text-[10px] font-bold text-sky-200/75">
            <span>{cfg.status_text || 'Menyiapkan layanan...'}</span>
            <span className="inline-flex items-center gap-1 text-[#f7ca14]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#f7ca14] anim-star-twinkle" />
              Sekaran
            </span>
          </div>
        </div>
      </div>
    );
  }

  // 3. Minimalis Bersih — Left-aligned editorial gallery + bottom edge progress hairline
  if (theme.id === 'minimal-editorial') {
    return (
      <div
        className={`${shellCls} bg-white`}
        role={compact ? 'region' : 'status'}
        aria-label={compact ? `Pratinjau ${theme.name}` : 'Memuat Nesstip'}
        onClick={wrapClick}
      >
        <CloseBtn onClosePreview={onClosePreview} dark />

        <div className="relative z-10 w-full max-w-[290px] border-l-2 border-slate-900 pl-5 text-left">
          <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900">
            <img src="/logo-unnes-emblem.png" alt="Logo Nesstip" className="h-6 w-6 object-contain" />
          </div>
          <h2 className={`${compact ? 'text-2xl' : 'text-[34px]'} font-extrabold leading-none tracking-[-0.045em] text-slate-900`}>
            Nesstip.
          </h2>
          {cfg.tagline && (
            <p className="mt-2 text-xs font-medium text-slate-500">{cfg.tagline}</p>
          )}
          <div className="mt-4 flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-slate-900 splash-dot-a" />
            <span className="text-[11px] font-semibold tracking-wide text-slate-400">
              {cfg.status_text || 'Menyiapkan layanan...'}
            </span>
          </div>
        </div>

        {cfg.show_route && (
          <div className="absolute inset-x-0 bottom-0 h-1 overflow-hidden bg-slate-100" aria-hidden="true">
            <span
              className="splash-route-sweep-bar absolute inset-y-0 left-0 w-1/3"
              style={{ background: 'linear-gradient(90deg, transparent, #0f172a, transparent)' }}
            />
          </div>
        )}
      </div>
    );
  }

  // 4. Jastip Hangat — Tilted cafe/order receipt ticket card with 3-step stamps
  if (theme.id === 'gacoan-warm') {
    return (
      <div
        className={`${shellCls} bg-[#fff8ec]`}
        role={compact ? 'region' : 'status'}
        aria-label={compact ? `Pratinjau ${theme.name}` : 'Memuat Nesstip'}
        onClick={wrapClick}
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 25% 25%, rgba(245,158,11,0.2), transparent 46%), radial-gradient(circle at 75% 75%, rgba(234,88,12,0.14), transparent 50%)'
          }}
          aria-hidden="true"
        />
        <CloseBtn onClosePreview={onClosePreview} dark />

        <div className="anim-ticket-bob relative z-10 w-full max-w-[248px] rounded-2xl border border-amber-300/80 bg-white p-4 shadow-[0_18px_38px_-16px_rgba(180,83,9,0.35)]">
          <div className="flex items-center justify-between gap-2 pb-3">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#b45309] text-amber-100">
                <ShoppingBag className="h-4.5 w-4.5" />
              </span>
              <div className="text-left leading-tight">
                <div className="text-sm font-extrabold text-[#451a03]">Nesstip</div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-700">Tiket Jastip</div>
              </div>
            </div>
            <img src="/logo-unnes-emblem.png" alt="Logo UNNES" className="h-7 w-7 rounded-lg bg-[#0a3566] p-1 object-contain" />
          </div>

          <div className="border-t-2 border-dashed border-amber-200 py-3 text-left">
            {cfg.tagline && (
              <p className="text-[11px] font-semibold text-amber-900/80">{cfg.tagline}</p>
            )}
            {cfg.show_route && (
              <div className="mt-3 flex items-center justify-between gap-1 text-[10px] font-extrabold text-[#78350f]">
                {['Pesan', 'Titip', 'Antar'].map((step, i) => (
                  <div key={step} className="flex flex-1 flex-col items-center gap-1">
                    <span
                      className="anim-wave-dot h-2.5 w-2.5 rounded-full bg-[#f59e0b] ring-2 ring-amber-200"
                      style={{ animationDelay: `${i * 0.22}s` }}
                    />
                    <span>{step}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl bg-amber-50 px-2.5 py-1.5 text-center text-[10px] font-bold text-amber-800">
            {cfg.status_text || 'Menyiapkan layanan...'}
          </div>
        </div>
      </div>
    );
  }

  // 5. Kilat Hijau — Express Bike riding across A -> B lane
  if (theme.id === 'emerald-speed') {
    return (
      <div
        className={`${shellCls} bg-[#ecfdf5] bg-grid-subtle`}
        role={compact ? 'region' : 'status'}
        aria-label={compact ? `Pratinjau ${theme.name}` : 'Memuat Nesstip'}
        onClick={wrapClick}
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(circle at 50% 45%, rgba(16,185,129,0.2), transparent 55%)' }}
          aria-hidden="true"
        />
        <CloseBtn onClosePreview={onClosePreview} dark />

        <div className="relative z-10 flex flex-col items-center text-center">
          <div className="flex items-center gap-2">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#065f46] shadow-md shadow-emerald-900/25">
              <img src="/logo-unnes-emblem.png" alt="Logo UNNES" className="h-7 w-7 object-contain" />
            </span>
            <div className="text-left">
              <div className="flex items-center gap-1.5">
                <span className="text-2xl font-extrabold italic tracking-tight text-[#022c22]">Nesstip</span>
                <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[9px] font-extrabold uppercase text-white">
                  Kilat
                </span>
              </div>
              {cfg.tagline && (
                <p className="text-[11px] font-semibold text-emerald-900/70">{cfg.tagline}</p>
              )}
            </div>
          </div>

          {cfg.show_route && (
            <div className={`relative mt-6 ${compact ? 'w-40' : 'w-52'}`} aria-hidden="true">
              <div className="relative h-7 overflow-hidden">
                <span
                  className={`anim-bike-lane ${compact ? 'anim-bike-lane-compact' : ''} absolute left-0 top-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#065f46] text-emerald-200 shadow-sm`}
                >
                  <Bike className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#065f46]" />
                <span className="h-1 flex-1 rounded-full bg-emerald-200/90">
                  <span className="block h-full w-full rounded-full border-t-2 border-dashed border-emerald-600/60" />
                </span>
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500 ring-2 ring-white" />
              </div>
            </div>
          )}

          <span className="mt-3 text-[11px] font-bold tracking-wide text-emerald-800/80">
            {cfg.status_text || 'Menyiapkan layanan...'}
          </span>
        </div>
      </div>
    );
  }

  // 6. Blueprint Teknik — CAD Corner Crop-Marks + Spinning Reticle + 10-block LED meter
  if (theme.id === 'blueprint-tech') {
    return (
      <div
        className={`${shellCls} bg-[#eaf2fb] splash-bg-blueprint`}
        role={compact ? 'region' : 'status'}
        aria-label={compact ? `Pratinjau ${theme.name}` : 'Memuat Nesstip'}
        onClick={wrapClick}
      >
        <CloseBtn onClosePreview={onClosePreview} dark />

        <div className="relative z-10 w-full max-w-[270px] border border-[#0284c7]/30 bg-white/70 p-5 text-center backdrop-blur-[2px]">
          <span className="absolute -left-1 -top-1 h-3.5 w-3.5 border-l-2 border-t-2 border-[#0c2a4d]" aria-hidden="true" />
          <span className="absolute -right-1 -top-1 h-3.5 w-3.5 border-r-2 border-t-2 border-[#0c2a4d]" aria-hidden="true" />
          <span className="absolute -bottom-1 -left-1 h-3.5 w-3.5 border-b-2 border-l-2 border-[#0c2a4d]" aria-hidden="true" />
          <span className="absolute -bottom-1 -right-1 h-3.5 w-3.5 border-b-2 border-r-2 border-[#0c2a4d]" aria-hidden="true" />

          <div className="mb-2 font-mono text-[9px] font-bold uppercase tracking-[0.22em] text-[#0284c7]">
            SYS.BOOT // UNNES-FT
          </div>

          <div className="relative mx-auto flex h-16 w-16 items-center justify-center">
            <span
              className="splash-orbit-ring pointer-events-none absolute inset-0 rounded-lg border border-dashed border-[#0284c7]"
              style={{ animationDuration: '8s' }}
              aria-hidden="true"
            />
            <div className="relative z-10 flex h-12 w-12 items-center justify-center rounded-lg bg-[#0c2a4d] shadow-md">
              <img src="/logo-unnes-emblem.png" alt="Logo UNNES" className="h-8 w-8 object-contain" />
            </div>
          </div>

          <div className="mt-3 text-lg font-extrabold tracking-tight text-[#0c2a4d]">
            NESSTIP<span className="font-mono text-xs text-[#0284c7]">_v2</span>
          </div>
          {cfg.tagline && (
            <p className="mt-0.5 font-mono text-[10px] font-semibold text-[#0c2a4d]/70">{cfg.tagline}</p>
          )}

          {cfg.show_route && (
            <div className="mt-4 flex items-center justify-center gap-1" aria-hidden="true">
              {Array.from({ length: 10 }).map((_, i) => (
                <span
                  key={i}
                  className="anim-led-block h-3 w-2.5 rounded-[2px] bg-[#0284c7]"
                  style={{ animationDelay: `${i * 0.1}s` }}
                />
              ))}
            </div>
          )}

          <div className="mt-3 font-mono text-[10px] font-bold text-[#0c2a4d]/65">
            &gt; {cfg.status_text || 'Menyiapkan layanan...'}
          </div>
        </div>
      </div>
    );
  }

  // 7. Senja Banaran — Rising sunset horizon semicircle + circular medallion + 4-dot wave
  if (theme.id === 'sunset-banaran') {
    return (
      <div
        className={`${shellCls} bg-[linear-gradient(175deg,#fff1f2_0%,#ffe4e6_40%,#fef3c7_100%)]`}
        role={compact ? 'region' : 'status'}
        aria-label={compact ? `Pratinjau ${theme.name}` : 'Memuat Nesstip'}
        onClick={wrapClick}
      >
        <div
          className="anim-horizon-glow pointer-events-none absolute -bottom-24 left-1/2 h-56 w-[440px] rounded-full bg-[linear-gradient(180deg,rgba(251,146,60,0.42)_0%,rgba(244,63,94,0.2)_100%)] blur-xl"
          aria-hidden="true"
        />
        <CloseBtn onClosePreview={onClosePreview} dark />

        <div className="relative z-10 flex flex-col items-center text-center">
          <div className="relative flex h-20 w-20 items-center justify-center">
            <span className="splash-orbit-ring pointer-events-none absolute inset-0 rounded-full border border-dashed border-rose-400/70" aria-hidden="true" />
            <div className="flex h-15 w-15 items-center justify-center rounded-full bg-[linear-gradient(135deg,#9f1239_0%,#e11d48_100%)] shadow-[0_14px_30px_-8px_rgba(190,18,60,0.5)] ring-4 ring-white/80">
              <img src="/logo-unnes-emblem.png" alt="Logo UNNES" className="h-9 w-9 object-contain" />
            </div>
          </div>

          <h2 className="mt-4 text-2xl font-extrabold tracking-[-0.03em] text-[#4c0519]">
            Nesstip <span className="text-[#e11d48]">Senja</span>
          </h2>
          {cfg.tagline && (
            <p className="mt-0.5 text-xs font-semibold text-rose-900/70">{cfg.tagline}</p>
          )}

          {cfg.show_route && (
            <div className="mt-5 flex items-center gap-2" aria-hidden="true">
              {['#9f1239', '#e11d48', '#f97316', '#f59e0b'].map((c, idx) => (
                <span
                  key={c}
                  className="anim-wave-dot h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: c, animationDelay: `${idx * 0.14}s` }}
                />
              ))}
            </div>
          )}

          <span className="mt-3 text-[11px] font-bold text-rose-800/75">
            {cfg.status_text || 'Menyiapkan layanan...'}
          </span>
        </div>
      </div>
    );
  }

  // 8. Neo Brutal — Bold tilted poster sticker card + chunky bouncing square blocks
  if (theme.id === 'neo-brutal') {
    return (
      <div
        className={`${shellCls} bg-[#fefce8] bg-grid-subtle`}
        role={compact ? 'region' : 'status'}
        aria-label={compact ? `Pratinjau ${theme.name}` : 'Memuat Nesstip'}
        onClick={wrapClick}
      >
        <CloseBtn onClosePreview={onClosePreview} dark />

        <div className="relative z-10 w-full max-w-[260px] -rotate-1 rounded-2xl border-[3px] border-[#022638] bg-white p-5 text-center shadow-[6px_6px_0_#022638]">
          <div className="mx-auto mb-3 inline-flex h-14 w-14 items-center justify-center rounded-xl border-2 border-[#022638] bg-[#022638] shadow-[4px_4px_0_#f7ca14]">
            <img src="/logo-unnes-emblem.png" alt="Logo UNNES" className="h-9 w-9 object-contain" />
          </div>

          <div className="text-2xl font-black uppercase tracking-[-0.03em] text-[#022638]">
            NESSTIP!
          </div>
          <span className="mt-1 inline-block rounded border-2 border-[#022638] bg-[#f7ca14] px-2 py-0.5 text-[10px] font-black uppercase text-[#022638]">
            UNNES SEKARAN
          </span>
          {cfg.tagline && (
            <p className="mt-2 text-[11px] font-bold text-[#022638]/75">{cfg.tagline}</p>
          )}

          {cfg.show_route && (
            <div className="mt-4 flex items-center justify-center gap-1.5" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <span
                  key={i}
                  className={`anim-brutal-block h-3.5 w-3.5 border-2 border-[#022638] ${
                    i % 2 === 0 ? 'bg-[#f7ca14]' : 'bg-[#0a3566]'
                  }`}
                  style={{ animationDelay: `${i * 0.14}s` }}
                />
              ))}
            </div>
          )}

          <p className="mt-3 text-[10px] font-black uppercase tracking-wider text-[#022638]/60">
            {cfg.status_text || 'Menyiapkan layanan...'}
          </p>
        </div>
      </div>
    );
  }

  // 9. Aurora Frost — Frosted glass card + SVG circular spinning arc around glowing orb
  if (theme.id === 'aurora-glass') {
    return (
      <div
        className={`${shellCls} bg-[linear-gradient(140deg,#eef2ff_0%,#f0fdfa_52%,#f8fafc_100%)]`}
        role={compact ? 'region' : 'status'}
        aria-label={compact ? `Pratinjau ${theme.name}` : 'Memuat Nesstip'}
        onClick={wrapClick}
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 22% 28%, rgba(99,102,241,0.28), transparent 46%), radial-gradient(circle at 78% 72%, rgba(20,184,166,0.24), transparent 48%), radial-gradient(circle at 55% 20%, rgba(56,189,248,0.18), transparent 44%)'
          }}
          aria-hidden="true"
        />
        <CloseBtn onClosePreview={onClosePreview} dark />

        <div className="relative z-10 flex w-full max-w-[260px] flex-col items-center rounded-3xl border border-white/80 bg-white/55 px-6 py-6 text-center shadow-[0_24px_60px_-22px_rgba(79,70,229,0.28)] backdrop-blur-xl">
          <div className="relative flex h-20 w-20 items-center justify-center">
            {cfg.show_route && (
              <svg className="anim-arc-spin absolute inset-0 h-20 w-20" viewBox="0 0 80 80" aria-hidden="true">
                <defs>
                  <linearGradient id="auroraArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#4f46e5" />
                    <stop offset="100%" stopColor="#14b8a6" />
                  </linearGradient>
                </defs>
                <circle cx="40" cy="40" r="35" fill="none" stroke="rgba(79,70,229,0.12)" strokeWidth="4" />
                <circle
                  cx="40"
                  cy="40"
                  r="35"
                  fill="none"
                  stroke="url(#auroraArcGrad)"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray="68 160"
                />
              </svg>
            )}
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-950/90 shadow-lg ring-1 ring-white/40">
              <img src="/logo-unnes-emblem.png" alt="Logo UNNES" className="h-7 w-7 object-contain" />
            </div>
          </div>

          <span className="mt-4 text-lg font-extrabold tracking-tight text-slate-900">Nesstip</span>
          {cfg.tagline && (
            <p className="mt-0.5 text-[11px] font-medium text-slate-600">{cfg.tagline}</p>
          )}
          <span className="mt-3 rounded-full bg-indigo-600/10 px-3 py-0.5 text-[10px] font-bold text-indigo-700">
            {cfg.status_text || 'Menyiapkan layanan...'}
          </span>
        </div>
      </div>
    );
  }

  // 10. Monokrom Tinta — Swiss minimalist high-fashion typographic poster
  if (theme.id === 'monochrome-ink') {
    return (
      <div
        className={`${shellCls} bg-[#fafafa]`}
        role={compact ? 'region' : 'status'}
        aria-label={compact ? `Pratinjau ${theme.name}` : 'Memuat Nesstip'}
        onClick={wrapClick}
      >
        <CloseBtn onClosePreview={onClosePreview} dark />

        <div className="relative z-10 flex w-full max-w-[290px] flex-col items-center text-center">
          <div className="mb-5 flex h-10 w-10 items-center justify-center rounded-full bg-zinc-900">
            <img src="/logo-unnes-emblem.png" alt="Logo UNNES" className="h-5 w-5 object-contain grayscale brightness-125" />
          </div>

          <div className={`${compact ? 'text-2xl' : 'text-[32px]'} font-extrabold uppercase tracking-[0.22em] text-zinc-900`}>
            NESSTIP
          </div>
          {cfg.tagline && (
            <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
              {cfg.tagline}
            </p>
          )}

          {cfg.show_route && (
            <div className="relative mt-6 h-[2px] w-44 overflow-hidden bg-zinc-200" aria-hidden="true">
              <span
                className="splash-route-sweep-bar absolute inset-y-0 left-0 w-1/3 bg-zinc-900"
              />
            </div>
          )}

          <div className="mt-4 flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
            <span>UNNES</span>
            <span>·</span>
            <span>{cfg.status_text || 'Loading'}</span>
          </div>
        </div>
      </div>
    );
  }

  // 1. UNNES Klasik (Default) — Official campus radar + A -> B route track
  const outerSize = compact ? 'h-16 w-16' : 'h-20 w-20';
  const tileSize = compact ? 'h-13 w-13' : 'h-16 w-16';
  const logoSize = compact ? 'h-8 w-8' : 'h-10 w-10';

  return (
    <div
      className={`${shellCls} ${theme.bgClass}`}
      role={compact ? 'region' : 'status'}
      aria-label={compact ? `Pratinjau tema loading ${theme.name}` : 'Memuat Nesstip'}
      onClick={wrapClick}
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: theme.overlayStyle }}
        aria-hidden="true"
      />
      <CloseBtn onClosePreview={onClosePreview} />

      <div className="relative z-10 flex flex-col items-center text-center">
        <div className={`relative flex items-center justify-center ${outerSize}`}>
          <span className={`radar-ring ${theme.ring1Class}`} aria-hidden="true" />
          <span className={`radar-ring radar-ring-delay ${theme.ring2Class}`} aria-hidden="true" />
          <div className={`anim-splash-emblem relative z-10 flex items-center justify-center ${tileSize} ${theme.tileClass}`}>
            <img
              src="/logo-unnes-emblem.png"
              alt="Logo Nesstip UNNES"
              className={`${logoSize} object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.2)]`}
            />
          </div>
        </div>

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
            <p className={`mt-1 text-[11px] font-semibold ${theme.taglineClass}`}>{cfg.tagline}</p>
          )}
        </div>

        {cfg.show_route && (
          <div
            className={`anim-splash-word flex items-center gap-2 ${compact ? 'mt-4 w-36' : 'mt-6 w-48'}`}
            aria-hidden="true"
          >
            <span className={`splash-dot-a flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px] font-extrabold shadow-sm ${theme.dotAClass}`}>
              A
            </span>
            <span className={`relative h-1.5 flex-1 overflow-hidden rounded-full ${theme.trackClass}`}>
              <span
                className="splash-route-sweep-bar absolute inset-y-0 left-0 w-2/5 rounded-full"
                style={{ background: theme.sweepStyle }}
              />
            </span>
            <span className={`splash-dot-b flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px] font-extrabold shadow-sm ${theme.dotBClass}`}>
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
