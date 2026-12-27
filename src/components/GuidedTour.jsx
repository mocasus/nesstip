import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Check, Sparkles, X } from 'lucide-react';

const PAD = 8;
const VIEW_MARGIN = 12;
const GAP = 14;

/**
 * Game-style spotlight coachmark tour (zero external deps).
 * - Dims viewport with a smooth cutout & glowing gold ring around the target element.
 * - Glides smoothly between targets using GPU-friendly CSS transitions.
 * - Automatically skips steps whose target element is not currently mounted.
 */
export function GuidedTour({ open, steps = [], storageKey = '', title = 'Tur Singkat', onClose }) {
  const [idx, setIdx] = useState(0);
  const [rect, setRect] = useState(null);
  const [tipSize, setTipSize] = useState({ w: 320, h: 170 });
  const tipRef = useRef(null);

  // Filter down to steps whose selector currently exists in the DOM
  const activeSteps = useMemo(() => {
    if (!open || typeof document === 'undefined') return [];
    return steps.filter((s) => {
      try {
        const el = document.querySelector(s.selector);
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      } catch {
        return false;
      }
    });
  }, [open, steps]);

  const safeIdx = Math.min(idx, Math.max(0, activeSteps.length - 1));
  const current = activeSteps[safeIdx] || null;
  const isLast = safeIdx >= activeSteps.length - 1;

  const finish = useCallback(() => {
    if (storageKey) {
      try {
        localStorage.setItem(storageKey, 'done');
      } catch {
        // ignore storage errors
      }
    }
    setIdx(0);
    setRect(null);
    onClose?.();
  }, [onClose, storageKey]);

  const goNext = useCallback(() => {
    if (isLast) {
      finish();
    } else {
      setIdx((v) => Math.min(activeSteps.length - 1, v + 1));
    }
  }, [activeSteps.length, finish, isLast]);

  const goPrev = useCallback(() => {
    setIdx((v) => Math.max(0, v - 1));
  }, []);

  // Reset step index whenever tour opens
  useEffect(() => {
    if (open) setIdx(0);
  }, [open]);

  // Measure target rect & keep it synced on scroll/resize
  useEffect(() => {
    if (!open || !current) {
      setRect(null);
      return undefined;
    }

    let rafId = 0;
    const measure = () => {
      const el = document.querySelector(current.selector);
      if (!el) return;
      const r = el.getBoundingClientRect();
      setRect({
        top: r.top,
        left: r.left,
        width: r.width,
        height: r.height
      });
    };

    const el = document.querySelector(current.selector);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    }
    measure();
    const t1 = setTimeout(measure, 180);
    const t2 = setTimeout(measure, 420);

    const schedule = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(measure);
    };
    window.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', schedule);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
    };
  }, [open, current]);

  // Measure tooltip size so positioning never overflows viewport
  useLayoutEffect(() => {
    if (!open || !tipRef.current) return;
    const r = tipRef.current.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      setTipSize({ w: r.width, h: r.height });
    }
  }, [open, safeIdx, rect?.width, rect?.height]);

  // Keyboard controls (Escape, ArrowLeft, ArrowRight, Enter)
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        finish();
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finish, goNext, goPrev, open]);

  if (!open || typeof document === 'undefined' || !current) return null;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const spotWidth = Math.min(vw - VIEW_MARGIN * 2, Math.max(40, (rect?.width || 120) + PAD * 2));
  const spotHeight = Math.min(vh - VIEW_MARGIN * 2, Math.max(36, (rect?.height || 48) + PAD * 2));
  const spotLeft = rect
    ? Math.max(VIEW_MARGIN, Math.min(vw - VIEW_MARGIN - spotWidth, rect.left - PAD))
    : Math.max(VIEW_MARGIN, (vw - spotWidth) / 2);
  const spotTop = rect
    ? Math.max(VIEW_MARGIN, Math.min(vh - VIEW_MARGIN - spotHeight, rect.top - PAD))
    : Math.max(VIEW_MARGIN, (vh - spotHeight) / 2);

  // Place tooltip below if enough space, else above, else clamp nicely at bottom
  const spaceBelow = vh - (spotTop + spotHeight) - VIEW_MARGIN;
  const spaceAbove = spotTop - VIEW_MARGIN;
  const placeBelow = spaceBelow >= tipSize.h + GAP || spaceBelow >= spaceAbove;
  const maxTipW = Math.min(340, vw - VIEW_MARGIN * 2);
  const desiredTipLeft = spotLeft + spotWidth / 2 - maxTipW / 2;
  const tipLeft = Math.max(VIEW_MARGIN, Math.min(vw - VIEW_MARGIN - maxTipW, desiredTipLeft));
  const rawTipTop = placeBelow
    ? spotTop + spotHeight + GAP
    : spotTop - tipSize.h - GAP;
  const tipTop = Math.max(VIEW_MARGIN, Math.min(vh - VIEW_MARGIN - tipSize.h, rawTipTop));

  const targetCenterX = spotLeft + spotWidth / 2;
  const arrowLeft = Math.max(20, Math.min(maxTipW - 20, targetCenterX - tipLeft));

  return createPortal(
    <div
      className="fixed inset-0 z-[80]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {/* Clickable transparent shield so clicks outside buttons don't trigger underlying actions */}
      <div
        className="fixed inset-0 cursor-default"
        onClick={finish}
        aria-hidden="true"
      />

      {/* Glowing Cutout Spotlight Frame (glides smoothly between targets) */}
      <div
        className="pointer-events-none fixed z-[80] rounded-2xl border-[2.5px] border-[#f7ca14] transition-[top,left,width,height] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{
          top: spotTop,
          left: spotLeft,
          width: spotWidth,
          height: spotHeight,
          boxShadow: '0 0 0 9999px rgba(2, 38, 56, 0.66), 0 0 0 6px rgba(247, 202, 20, 0.28), 0 0 28px rgba(247, 202, 20, 0.45)'
        }}
        aria-hidden="true"
      />

      {/* Coachmark Tooltip Card */}
      <div
        ref={tipRef}
        className="anim-dialog fixed z-[81] rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl transition-[top,left] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{
          top: tipTop,
          left: tipLeft,
          width: maxTipW
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pointer arrow */}
        <span
          className={`pointer-events-none absolute h-3 w-3 rotate-45 bg-white ${
            placeBelow
              ? '-top-1.5 border-l border-t border-slate-200'
              : '-bottom-1.5 border-b border-r border-slate-200'
          }`}
          style={{ left: arrowLeft - 6 }}
          aria-hidden="true"
        />

        {/* Header: Step badge + close */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#0a3566] px-2.5 py-0.5 text-[10px] font-extrabold text-[#f7ca14]">
            <Sparkles className="h-3 w-3" />
            <span className="num">
              Misi {safeIdx + 1} / {activeSteps.length}
            </span>
          </span>
          <button
            type="button"
            onClick={finish}
            aria-label="Tutup tur"
            className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Title & Copy */}
        <h3 className="text-sm font-extrabold text-[#022638]">{current.title}</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">{current.desc}</p>

        {/* Progress dots */}
        <div className="mt-3 flex items-center gap-1">
          {activeSteps.map((s, i) => (
            <span
              key={s.selector}
              className={`h-1.5 rounded-full transition-[width,background-color] duration-200 ${
                i === safeIdx
                  ? 'w-5 bg-[#0a3566]'
                  : i < safeIdx
                    ? 'w-2 bg-[#f7ca14]'
                    : 'w-2 bg-slate-200'
              }`}
            />
          ))}
        </div>

        {/* Actions */}
        <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={finish}
            className="text-xs font-bold text-slate-400 hover:text-slate-700"
          >
            Lewati
          </button>
          <div className="flex items-center gap-1.5">
            {safeIdx > 0 && (
              <button
                type="button"
                onClick={goPrev}
                aria-label="Langkah sebelumnya"
                className="anim-press inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={goNext}
              className="anim-press inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#0a3566] px-3.5 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
            >
              <span>{isLast ? 'Selesai!' : 'Lanjut'}</span>
              {isLast ? <Check className="h-3.5 w-3.5" /> : <ArrowRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
