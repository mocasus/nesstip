/**
 * Compact GPU-only sliding pill segmented control following Animate UI tokens.
 * Outer height strictly matches sibling inputs (h-8 for sm, h-10 for md).
 */
export function SlidingSegmented({
  options = [],
  value,
  onChange,
  ariaLabel = 'Pilihan',
  tone = 'light', // 'light' | 'navy'
  size = 'md', // 'sm' (h-8) | 'md' (h-9) | 'lg' (h-10)
  rounded = 'xl', // 'full' | 'xl' | '2xl'
  className = ''
}) {
  const count = Math.max(1, options.length);
  const activeIdx = Math.max(0, options.findIndex((o) => o.value === value));

  const radiusOuter = rounded === 'full' ? 'rounded-full' : rounded === '2xl' ? 'rounded-2xl' : 'rounded-xl';
  const radiusInner = rounded === 'full' ? 'rounded-full' : rounded === '2xl' ? 'rounded-xl' : 'rounded-[10px]';
  const heightCls = size === 'sm' ? 'h-8 text-[11px]' : size === 'md' ? 'h-9 text-xs' : 'h-10 text-[11px]';

  const thumbCls =
    tone === 'navy'
      ? 'bg-[#0a3566] shadow-[0_1px_2px_rgba(2,38,56,0.18)]'
      : 'bg-white shadow-[0_1px_3px_rgba(2,38,56,0.1)]';

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`relative grid w-full select-none bg-slate-100 p-0.5 ${radiusOuter} ${heightCls} ${className}`}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
    >
      {/* Gliding indicator pill */}
      <span
        aria-hidden="true"
        className={`anim-pill-thumb pointer-events-none absolute inset-y-0.5 left-0.5 ${radiusInner} ${thumbCls}`}
        style={{
          width: `calc((100% - 4px) / ${count})`,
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
            className={`relative z-10 inline-flex h-full items-center justify-center gap-1 whitespace-nowrap px-2 font-extrabold transition-colors duration-150 ${radiusInner} ${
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
