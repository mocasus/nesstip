import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Info,
  MapPin,
  Megaphone,
  Sparkles,
  X
} from 'lucide-react';
import { fmtDateRelative } from '../data/unnes';

const TONE_META = {
  event: {
    label: 'Event',
    icon: CalendarDays,
    bar: 'from-[#0a3566] to-[#022638]',
    badge: 'bg-[#f7ca14] text-[#022638]'
  },
  promo: {
    label: 'Promo',
    icon: Sparkles,
    bar: 'from-amber-500 to-amber-600',
    badge: 'bg-white text-amber-800'
  },
  alert: {
    label: 'Penting',
    icon: AlertTriangle,
    bar: 'from-rose-600 to-rose-700',
    badge: 'bg-white text-rose-700'
  },
  info: {
    label: 'Info',
    icon: Info,
    bar: 'from-[#0a3566] to-[#154c8a]',
    badge: 'bg-[#f7ca14] text-[#022638]'
  }
};

function formatEventTime(value) {
  if (!value) return '';
  try {
    return new Date(value).toLocaleString('id-ID', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '';
  }
}

export function AnnouncementPopupModal({
  open,
  announcements = [],
  initialIndex = 0,
  onClose
}) {
  const [idx, setIdx] = useState(initialIndex);

  useEffect(() => {
    setIdx(Math.max(0, Math.min(Math.max(0, announcements.length - 1), initialIndex)));
  }, [initialIndex, announcements.length, open]);

  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
      if (e.key === 'ArrowRight') setIdx((v) => Math.min(announcements.length - 1, v + 1));
      if (e.key === 'ArrowLeft') setIdx((v) => Math.max(0, v - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose, announcements.length]);

  if (!open || !announcements.length || typeof document === 'undefined') return null;

  const item = announcements[Math.min(idx, announcements.length - 1)];
  const tone = TONE_META[item.tone] || TONE_META.info;
  const ToneIcon = tone.icon;
  const eventTimeStr = formatEventTime(item.event_date);

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      className="anim-fade fixed inset-0 z-[160] flex items-end justify-center bg-[#022638]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        role="dialog"
        aria-label="Info pemberitahuan"
        className="anim-dialog flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
      >
        {/* Colored Top Header */}
        <div className={`shrink-0 bg-gradient-to-br ${tone.bar} px-5 pb-4 pt-3 text-white sm:pt-4`}>
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-white/30 sm:hidden" aria-hidden="true" />
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                <ToneIcon className="h-4.5 w-4.5" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wide ${tone.badge}`}>
                    {tone.label}
                  </span>
                  {item.created_at && (
                    <span className="text-[10.5px] font-medium text-white/80">
                      {fmtDateRelative(item.created_at)}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white/75">
                  <Megaphone className="h-3 w-3" />
                  Pemberitahuan Nesstip
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pemberitahuan"
              className="anim-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-5">
          <h3 className="text-lg font-extrabold leading-snug text-[#022638]">
            {item.title}
          </h3>

          {(eventTimeStr || item.location) && (
            <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-[#0a3566]">
              {eventTimeStr && (
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5 text-[#d4a400]" />
                  {eventTimeStr}
                </span>
              )}
              {item.location && (
                <span className="inline-flex items-center gap-1.5 text-slate-600">
                  <MapPin className="h-3.5 w-3.5 text-[#0a3566]" />
                  {item.location}
                </span>
              )}
            </div>
          )}

          {item.body && (
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-600">
              {item.body}
            </p>
          )}

          {item.cta_url && /^https?:\/\//i.test(item.cta_url) && (
            <a
              href={item.cta_url}
              target="_blank"
              rel="noreferrer"
              className="anim-press inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
            >
              <span>{item.cta_label || 'Selengkapnya'}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        {/* Footer / Pagination */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {announcements.length > 1 ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => setIdx((v) => Math.max(0, v - 1))}
                aria-label="Sebelumnya"
                className="anim-press flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#0a3566] disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="num px-1.5 text-xs font-extrabold text-slate-600">
                {idx + 1} / {announcements.length}
              </span>
              <button
                type="button"
                disabled={idx >= announcements.length - 1}
                onClick={() => setIdx((v) => Math.min(announcements.length - 1, v + 1))}
                aria-label="Berikutnya"
                className="anim-press flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#0a3566] disabled:opacity-35"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <span className="text-[11px] font-medium text-slate-400">Info terbaru</span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="anim-press h-9 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-white hover:bg-[#022638]"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
