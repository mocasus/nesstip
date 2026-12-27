export const LOADING_SETTINGS_STORAGE_KEY = 'nesstip_loading_settings_v1';

export const DEFAULT_LOADING_SETTINGS = {
  theme: 'unnes-classic',
  duration_ms: 1600,
  tagline: 'Anjem & Jastip Kampus Sekaran',
  status_text: 'Menyiapkan layanan...',
  show_route: true
};

export const LOADING_DURATION_PRESETS = [
  { label: '0.8 dtk', value: 800 },
  { label: '1.2 dtk', value: 1200 },
  { label: '1.6 dtk', value: 1600 },
  { label: '2.5 dtk', value: 2500 },
  { label: '3.5 dtk', value: 3500 },
  { label: '5.0 dtk', value: 5000 }
];

export const LOADING_THEMES = [
  {
    id: 'unnes-classic',
    name: 'UNNES Klasik',
    desc: 'Navy & emas khas kampus dengan grid halus dan radar A→B.',
    swatches: ['#f5f7fa', '#0a3566', '#f7ca14'],
    bgClass: 'bg-[#f5f7fa] bg-grid-subtle',
    overlayStyle:
      'radial-gradient(circle at 50% 42%, rgba(247,202,20,0.16), transparent 52%), radial-gradient(circle at 50% 58%, rgba(10,53,102,0.09), transparent 58%)',
    tileClass:
      'rounded-2xl bg-[#0a3566] shadow-[0_14px_32px_-12px_rgba(10,53,102,0.55)] ring-1 ring-white/15',
    ring1Class: 'rounded-[1.35rem] border-[#0a3566]/25',
    ring2Class: 'rounded-[1.35rem] border-[#f7ca14]',
    titleClass: 'text-[#022638]',
    badgeClass: 'bg-[#f7ca14] text-[#022638]',
    taglineClass: 'text-slate-500',
    statusClass: 'text-slate-400',
    dotAClass: 'bg-[#0a3566] text-[#f7ca14]',
    dotBClass: 'bg-[#f7ca14] text-[#022638] ring-1 ring-[#0a3566]/15',
    trackClass: 'bg-[#0a3566]/12',
    sweepStyle: 'linear-gradient(90deg, rgba(10,53,102,0), #0a3566 35%, #f7ca14 78%, rgba(247,202,20,0))',
    variant: 'radar'
  },
  {
    id: 'midnight-campus',
    name: 'Malam Sekaran',
    desc: 'Nuansa malam kampus biru tua dengan pendar emas elegan.',
    swatches: ['#041a33', '#0a3566', '#f7ca14'],
    bgClass: 'bg-[#041a33] bg-grid-hero',
    overlayStyle:
      'radial-gradient(circle at 50% 38%, rgba(247,202,20,0.18), transparent 48%), radial-gradient(circle at 50% 72%, rgba(14,165,233,0.14), transparent 56%)',
    tileClass:
      'rounded-2xl bg-[#0a3566]/90 shadow-[0_18px_40px_-10px_rgba(0,0,0,0.65)] ring-1 ring-[#f7ca14]/35',
    ring1Class: 'rounded-[1.35rem] border-[#f7ca14]/40',
    ring2Class: 'rounded-[1.35rem] border-sky-300/35',
    titleClass: 'text-white',
    badgeClass: 'bg-[#f7ca14] text-[#022638]',
    taglineClass: 'text-slate-300',
    statusClass: 'text-sky-200/75',
    dotAClass: 'bg-[#f7ca14] text-[#022638]',
    dotBClass: 'bg-sky-400 text-[#022638]',
    trackClass: 'bg-white/15',
    sweepStyle: 'linear-gradient(90deg, transparent, #f7ca14 45%, #38bdf8 82%, transparent)',
    variant: 'dock'
  },
  {
    id: 'minimal-editorial',
    name: 'Minimalis Bersih',
    desc: 'Putih lapang, tenang, tanpa distraksi berlebih.',
    swatches: ['#ffffff', '#0f172a', '#cbd5e1'],
    bgClass: 'bg-white',
    overlayStyle:
      'radial-gradient(circle at 50% 50%, rgba(15,23,42,0.035), transparent 60%)',
    tileClass:
      'rounded-2xl bg-slate-900 shadow-[0_10px_24px_-12px_rgba(15,23,42,0.35)] ring-1 ring-slate-200',
    ring1Class: 'rounded-[1.35rem] border-slate-300/70',
    ring2Class: 'rounded-[1.35rem] border-slate-900/25',
    titleClass: 'text-slate-900',
    badgeClass: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200',
    taglineClass: 'text-slate-500',
    statusClass: 'text-slate-400',
    dotAClass: 'bg-slate-900 text-white',
    dotBClass: 'bg-white text-slate-900 ring-1 ring-slate-300',
    trackClass: 'bg-slate-200',
    sweepStyle: 'linear-gradient(90deg, transparent, #0f172a 50%, transparent)',
    variant: 'editorial'
  },
  {
    id: 'gacoan-warm',
    name: 'Jastip Hangat',
    desc: 'Krem-amber hangat terinspirasi momen jastip makanan malam.',
    swatches: ['#fffaf0', '#b45309', '#f59e0b'],
    bgClass: 'bg-[#fffaf0]',
    overlayStyle:
      'radial-gradient(circle at 35% 35%, rgba(245,158,11,0.18), transparent 50%), radial-gradient(circle at 70% 65%, rgba(234,88,12,0.12), transparent 55%)',
    tileClass:
      'rounded-3xl bg-[#b45309] shadow-[0_16px_32px_-12px_rgba(180,83,9,0.5)] ring-2 ring-[#fde68a]/60',
    ring1Class: 'rounded-[1.6rem] border-amber-500/35',
    ring2Class: 'rounded-[1.6rem] border-orange-400/40',
    titleClass: 'text-[#451a03]',
    badgeClass: 'bg-[#f59e0b] text-[#451a03]',
    taglineClass: 'text-amber-900/70',
    statusClass: 'text-amber-700/75',
    dotAClass: 'bg-[#b45309] text-[#fef3c7]',
    dotBClass: 'bg-[#f59e0b] text-[#451a03]',
    trackClass: 'bg-amber-200/80',
    sweepStyle: 'linear-gradient(90deg, transparent, #b45309 35%, #f59e0b 75%, transparent)',
    variant: 'ticket'
  },
  {
    id: 'emerald-speed',
    name: 'Kilat Hijau',
    desc: 'Nuansa hijau zamrud energik khas mobilitas ojol cepat.',
    swatches: ['#ecfdf5', '#065f46', '#10b981'],
    bgClass: 'bg-[#ecfdf5] bg-grid-subtle',
    overlayStyle:
      'radial-gradient(circle at 50% 42%, rgba(16,185,129,0.18), transparent 54%), radial-gradient(circle at 50% 65%, rgba(6,95,70,0.08), transparent 58%)',
    tileClass:
      'rounded-2xl bg-[#065f46] shadow-[0_14px_30px_-10px_rgba(6,95,70,0.5)] ring-1 ring-emerald-300/30',
    ring1Class: 'rounded-[1.35rem] border-emerald-600/30',
    ring2Class: 'rounded-[1.35rem] border-emerald-400/55',
    titleClass: 'text-[#022c22]',
    badgeClass: 'bg-emerald-500 text-white',
    taglineClass: 'text-emerald-900/70',
    statusClass: 'text-emerald-700/75',
    dotAClass: 'bg-[#065f46] text-emerald-100',
    dotBClass: 'bg-emerald-400 text-[#022c22]',
    trackClass: 'bg-emerald-200/80',
    sweepStyle: 'linear-gradient(90deg, transparent, #065f46 38%, #10b981 78%, transparent)',
    variant: 'bike'
  },
  {
    id: 'blueprint-tech',
    name: 'Blueprint Teknik',
    desc: 'Grid presisi ala studio teknik FT dengan bingkai geometris.',
    swatches: ['#eaf2fb', '#0c2a4d', '#0284c7'],
    bgClass: 'bg-[#eaf2fb] splash-bg-blueprint',
    overlayStyle:
      'radial-gradient(circle at 50% 45%, rgba(2,132,199,0.12), transparent 56%)',
    tileClass:
      'rounded-xl bg-[#0c2a4d] shadow-[0_12px_28px_-12px_rgba(12,42,77,0.55)] ring-2 ring-[#0284c7]/45',
    ring1Class: 'rounded-xl border-[#0284c7]/40 border-dashed',
    ring2Class: 'rounded-xl border-[#0c2a4d]/30',
    titleClass: 'text-[#0c2a4d] tracking-[-0.02em]',
    badgeClass: 'bg-[#0284c7] text-white font-mono',
    taglineClass: 'text-[#0c2a4d]/70 font-mono',
    statusClass: 'text-[#0284c7] font-mono',
    dotAClass: 'bg-[#0c2a4d] text-sky-200',
    dotBClass: 'bg-[#0284c7] text-white',
    trackClass: 'bg-[#0c2a4d]/15',
    sweepStyle: 'linear-gradient(90deg, transparent, #0284c7 45%, #0c2a4d 85%, transparent)',
    variant: 'cad'
  },
  {
    id: 'sunset-banaran',
    name: 'Senja Banaran',
    desc: 'Gradasi koral-keemasan lembut seperti sore pulang kuliah.',
    swatches: ['#fff1f2', '#9f1239', '#fbbf24'],
    bgClass: 'bg-[linear-gradient(155deg,#fff1f2_0%,#fff7ed_55%,#fefce8_100%)]',
    overlayStyle:
      'radial-gradient(circle at 50% 35%, rgba(244,63,94,0.14), transparent 50%), radial-gradient(circle at 60% 72%, rgba(251,191,36,0.22), transparent 55%)',
    tileClass:
      'rounded-full bg-[linear-gradient(135deg,#9f1239_0%,#e11d48_100%)] shadow-[0_16px_34px_-12px_rgba(190,18,60,0.5)] ring-2 ring-white/80',
    ring1Class: 'rounded-full border-rose-400/40',
    ring2Class: 'rounded-full border-amber-400/50',
    titleClass: 'text-[#4c0519]',
    badgeClass: 'bg-amber-300 text-[#4c0519]',
    taglineClass: 'text-rose-900/70',
    statusClass: 'text-rose-700/70',
    dotAClass: 'bg-[#9f1239] text-amber-200',
    dotBClass: 'bg-amber-400 text-[#4c0519]',
    trackClass: 'bg-rose-200/75',
    sweepStyle: 'linear-gradient(90deg, transparent, #e11d48 40%, #fbbf24 80%, transparent)',
    variant: 'horizon'
  },
  {
    id: 'neo-brutal',
    name: 'Neo Brutal',
    desc: 'Kartu tegas dengan bayangan padat & kontras tinggi yang playful.',
    swatches: ['#fefce8', '#022638', '#f7ca14'],
    bgClass: 'bg-[#fefce8] bg-grid-subtle',
    overlayStyle: 'none',
    tileClass:
      'rounded-xl bg-[#022638] border-2 border-[#022638] shadow-[4px_4px_0_#f7ca14]',
    ring1Class: 'rounded-xl border-2 border-[#022638]/25',
    ring2Class: 'rounded-xl border-2 border-[#0a3566]/35',
    titleClass: 'text-[#022638]',
    badgeClass: 'bg-[#022638] text-[#f7ca14] border border-[#022638]',
    taglineClass: 'text-[#022638]/75',
    statusClass: 'text-[#022638]/65',
    dotAClass: 'bg-[#022638] text-[#f7ca14]',
    dotBClass: 'bg-[#f7ca14] text-[#022638] border border-[#022638]',
    trackClass: 'bg-white border border-[#022638]',
    sweepStyle: 'linear-gradient(90deg, #022638 0%, #022638 70%, #f7ca14 100%)',
    variant: 'poster'
  },
  {
    id: 'aurora-glass',
    name: 'Aurora Frost',
    desc: 'Efek kaca buram lembut di atas latar aurora indigo & mint.',
    swatches: ['#eef2ff', '#4f46e5', '#14b8a6'],
    bgClass: 'bg-[linear-gradient(140deg,#eef2ff_0%,#f0fdfa_52%,#f8fafc_100%)]',
    overlayStyle:
      'radial-gradient(circle at 28% 30%, rgba(99,102,241,0.22), transparent 46%), radial-gradient(circle at 75% 65%, rgba(20,184,166,0.2), transparent 48%)',
    tileClass:
      'rounded-[1.35rem] bg-indigo-950/80 backdrop-blur-md shadow-[0_14px_34px_-12px_rgba(79,70,229,0.4)] ring-1 ring-white/30',
    ring1Class: 'rounded-[1.6rem] border-indigo-400/35',
    ring2Class: 'rounded-[1.6rem] border-teal-400/40',
    titleClass: 'text-slate-900',
    badgeClass: 'bg-indigo-600 text-white',
    taglineClass: 'text-slate-600',
    statusClass: 'text-indigo-500/80',
    dotAClass: 'bg-indigo-600 text-white',
    dotBClass: 'bg-teal-500 text-white',
    trackClass: 'bg-indigo-100/90',
    sweepStyle: 'linear-gradient(90deg, transparent, #4f46e5 40%, #14b8a6 82%, transparent)',
    variant: 'glass'
  },
  {
    id: 'monochrome-ink',
    name: 'Monokrom Tinta',
    desc: 'Hitam arang & perak editorial untuk kesan modern klasik.',
    swatches: ['#fafafa', '#18181b', '#71717a'],
    bgClass: 'bg-[#fafafa]',
    overlayStyle:
      'radial-gradient(circle at 50% 48%, rgba(24,24,27,0.055), transparent 54%)',
    tileClass:
      'rounded-2xl bg-[#18181b] shadow-[0_14px_30px_-12px_rgba(24,24,27,0.45)] ring-1 ring-zinc-700/60',
    ring1Class: 'rounded-[1.35rem] border-zinc-400/45',
    ring2Class: 'rounded-[1.35rem] border-zinc-800/35',
    titleClass: 'text-zinc-900',
    badgeClass: 'bg-zinc-900 text-zinc-100',
    taglineClass: 'text-zinc-500',
    statusClass: 'text-zinc-400',
    dotAClass: 'bg-zinc-900 text-white',
    dotBClass: 'bg-zinc-300 text-zinc-900',
    trackClass: 'bg-zinc-200',
    sweepStyle: 'linear-gradient(90deg, transparent, #18181b 45%, #71717a 80%, transparent)',
    variant: 'swiss'
  }
];

const THEME_ID_SET = new Set(LOADING_THEMES.map((t) => t.id));

export function getLoadingTheme(themeId) {
  return LOADING_THEMES.find((t) => t.id === themeId) || LOADING_THEMES[0];
}

export function normalizeLoadingSettings(raw = {}) {
  const theme = THEME_ID_SET.has(raw?.theme) ? raw.theme : DEFAULT_LOADING_SETTINGS.theme;
  const parsedDur = Number(raw?.duration_ms ?? raw?.loading_duration_ms);
  const duration_ms = Number.isFinite(parsedDur)
    ? Math.max(300, Math.min(5000, Math.round(parsedDur)))
    : DEFAULT_LOADING_SETTINGS.duration_ms;
  const tagline = String(raw?.tagline ?? raw?.loading_tagline ?? DEFAULT_LOADING_SETTINGS.tagline)
    .trim()
    .slice(0, 60) || DEFAULT_LOADING_SETTINGS.tagline;
  const status_text = String(raw?.status_text ?? raw?.loading_status_text ?? DEFAULT_LOADING_SETTINGS.status_text)
    .trim()
    .slice(0, 40) || DEFAULT_LOADING_SETTINGS.status_text;
  const showRaw = raw?.show_route ?? raw?.loading_show_route;
  const show_route = showRaw === false || showRaw === 'false' ? false : true;
  return { theme, duration_ms, tagline, status_text, show_route };
}

export function readCachedLoadingSettings() {
  try {
    const raw = localStorage.getItem(LOADING_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_LOADING_SETTINGS;
    return normalizeLoadingSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_LOADING_SETTINGS;
  }
}

export function writeCachedLoadingSettings(settings) {
  const normalized = normalizeLoadingSettings(settings);
  try {
    localStorage.setItem(LOADING_SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore storage quota errors
  }
  return normalized;
}
