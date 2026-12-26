/**
 * GPU-only sliding pill segmented control following Animate UI tokens
 * (transform: translateX with ease.drawer, accessible tablist, zero layout thrash).
 */
export function SlidingSegmented({
  options = [],
  value,
  onChange,
  ariaLabel = 'Pilihan',
  tone = 'light', // 'light' | 'navy'
  size = 'md', // 'sm' | 'md'
  rounded = 'xl', // 'full' | 'xl' | '2xl'
  className = ''
}) {
  const count = Math.max(1, options.length);
  const activeIdx = Math.max(0, options.findIndex((o) => o.value === value));

  const radiusOuter = rounded === 'full' ? 'rounded-full' : rounded === '2xl' ? 'rounded-2xl' : 'rounded-xl';
  const radiusInner = rounded === 'full' ? 'rounded-full' : rounded === '2xl' ? 'rounded-xl' : 'rounded-lg';
  const heightCls = size === 'sm' ? 'h-8 text-[11px]' : 'h-10 text-xs';
  const padCls = size === 'sm' ? 'p-0.5' : 'p-1';
  const insetPx = size === 'sm' ? 2 : 4;

  const thumbCls =
    tone === 'navy'
      ? 'bg-[#0a3566] shadow-sm shadow-[#0a3566]/20'
      : 'bg-white shadow-sm ring-1 ring-slate-200/70';

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`relative grid w-full select-none bg-[#eef1f5] ${radiusOuter} ${padCls} ${className}`}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
    >
      {/* Gliding indicator pill */}
      <span
        aria-hidden="true"
        className={`anim-pill-thumb pointer-events-none absolute ${radiusInner} ${thumbCls}`}
        style={{
          top: `${insetPx}px`,
          bottom: `${insetPx}px`,
          left: `${insetPx}px`,
          width: `calc((100% - ${insetPx * 2}px) / ${count})`,
          transform: `translateX(${activeIdx * 100}%)`
        }}
      />

      {options.map((opt) => {
        const active = opt.value === value;
        const Icon = opt.icon;
        const activeText = tone === 'navy' ? 'text-white' : 'text-[#0a3566]';
        const activeIcon = tone === 'navy' ? 'text-[#f7ca14]' : 'text-[#0a3566]';
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange?.(opt.value)}
            className={`relative z-10 inline-flex items-center justify-center gap-1.5 whitespace-nowrap px-2 font-extrabold transition-colors duration-150 ${heightCls} ${radiusInner} ${
              active ? activeText : 'text-slate-500 hover:text-[#022638]'
            }`}
          >
            {Icon && (
              <Icon
                key={active ? `${opt.value}-on` : `${opt.value}-off`}
                className={`h-3.5 w-3.5 shrink-0 ${active ? `anim-icon-pop ${activeIcon}` : 'text-slate-400'}`}
              />
            )}
            <span className="truncate">{opt.label}</span>
            {opt.extra}
          </button>
        );
      })}
    </div>
  );
}
