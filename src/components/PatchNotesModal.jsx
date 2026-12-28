import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  MinusCircle,
  PlusCircle,
  ScrollText,
  ShieldCheck,
  SlidersHorizontal,
  Wrench,
  X
} from 'lucide-react';
import { fmtDateRelative } from '../data/unnes';

export const PATCH_TYPE_META = {
  new: {
    label: 'New',
    heading: 'Fitur Baru',
    cls: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    dot: 'bg-emerald-500',
    titleCls: 'text-emerald-800',
    icon: PlusCircle
  },
  fixing: {
    label: 'Fixing',
    heading: 'Perbaikan',
    cls: 'border-sky-200 bg-sky-50 text-sky-800',
    dot: 'bg-sky-500',
    titleCls: 'text-sky-800',
    icon: Wrench
  },
  adjust: {
    label: 'Adjust',
    heading: 'Penyesuaian',
    cls: 'border-amber-200 bg-[#fff9db] text-[#755800]',
    dot: 'bg-amber-500',
    titleCls: 'text-[#755800]',
    icon: SlidersHorizontal
  },
  remove: {
    label: 'Remove',
    heading: 'Dihapus',
    cls: 'border-rose-200 bg-rose-50 text-rose-700',
    dot: 'bg-rose-500',
    titleCls: 'text-rose-700',
    icon: MinusCircle
  },
  security: {
    label: 'Security',
    heading: 'Keamanan',
    cls: 'border-[#0a3566]/20 bg-[#eef3f8] text-[#0a3566]',
    dot: 'bg-[#0a3566]',
    titleCls: 'text-[#0a3566]',
    icon: ShieldCheck
  }
};

const TYPE_ORDER = ['new', 'fixing', 'adjust', 'security', 'remove'];

export function PatchNotesModal({ open, notes = [], loading = false, focusVersion = '', onClose }) {
  const [filter, setFilter] = useState('all');
  const [highlightId, setHighlightId] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  // Auto-scroll ke versi patch note yang diklik dari notifikasi
  useEffect(() => {
    if (!open || !focusVersion || loading || !notes.length) return undefined;
    setFilter('all');
    const cleanTarget = String(focusVersion).trim().toLowerCase();
    const match = notes.find((n) => String(n.version || '').trim().toLowerCase() === cleanTarget);
    if (!match) return undefined;
    setHighlightId(match.id);
    const tScroll = setTimeout(() => {
      const el = document.getElementById(`patch-note-${match.id}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
    const tClear = setTimeout(() => setHighlightId(''), 2600);
    return () => {
      clearTimeout(tScroll);
      clearTimeout(tClear);
    };
  }, [open, focusVersion, loading, notes]);

  const countsByType = useMemo(() => {
    const counts = { all: 0, new: 0, fixing: 0, adjust: 0, security: 0, remove: 0 };
    for (const n of notes) {
      for (const it of Array.isArray(n.items) ? n.items : []) {
        const k = TYPE_ORDER.includes(it?.type) ? it.type : 'adjust';
        counts[k] += 1;
        counts.all += 1;
      }
    }
    return counts;
  }, [notes]);

  const filteredNotes = useMemo(() => {
    if (filter === 'all') return notes;
    return notes
      .map((n) => ({
        ...n,
        items: (Array.isArray(n.items) ? n.items : []).filter((it) => it?.type === filter)
      }))
      .filter((n) => n.items.length > 0);
  }, [notes, filter]);

  if (!open || typeof document === 'undefined') return null;

  const latestVersion = notes[0]?.version || '';

  return createPortal(
    <div
      onClick={(e) => e.target === e.currentTarget && onClose?.()}
      className="anim-fade fixed inset-0 z-[160] flex items-end justify-center bg-[#022638]/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-5"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Patch Notes Nesstip"
        className="anim-dialog flex h-[88dvh] max-h-[88dvh] w-full max-w-[640px] flex-col overflow-hidden rounded-t-3xl bg-white text-[#022638] shadow-[0_28px_70px_-20px_rgba(2,38,56,0.4)] sm:h-auto sm:max-h-[86dvh] sm:rounded-3xl"
      >
        {/* Mobile grab handle */}
        <div className="flex shrink-0 justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-slate-200" />
        </div>

        {/* Clean Editorial Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-5 py-3.5 sm:px-6 sm:py-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#0a3566] text-[#f7ca14]">
              <ScrollText className="h-[18px] w-[18px]" />
            </span>
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-extrabold tracking-[-0.02em] text-[#022638] sm:text-lg">
                  Patch Notes
                </h2>
                {latestVersion && (
                  <span className="num rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                    {latestVersion}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Pembaruan terbaru, perbaikan bug, dan peningkatan layanan Nesstip.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup patch notes"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-50 hover:text-[#022638]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Clean Filter Tabs with Counts */}
        <div className="flex shrink-0 gap-1.5 overflow-x-auto border-b border-slate-100 bg-slate-50/70 px-5 py-2.5 [scrollbar-width:none] sm:px-6">
          {[
            { id: 'all', label: 'Semua' },
            ...TYPE_ORDER.map((id) => ({ id, label: PATCH_TYPE_META[id].label }))
          ]
            .filter((f) => f.id === 'all' || countsByType[f.id] > 0)
            .map((f) => {
              const active = filter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`anim-press inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[11px] font-bold transition-colors ${
                    active
                      ? 'bg-[#0a3566] text-[#f7ca14]'
                      : 'border border-slate-200/80 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <span>{f.label}</span>
                  <span
                    className={`num rounded px-1 py-0 text-[10px] font-bold ${
                      active ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {countsByType[f.id]}
                  </span>
                </button>
              );
            })}
        </div>

        {/* Timeline Changelog Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
          {loading ? (
            <div className="space-y-4">
              {[1, 2].map((i) => (
                <div key={i} className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-slate-50" />
              ))}
            </div>
          ) : filteredNotes.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-12 text-center">
              <ScrollText className="h-6 w-6 text-slate-300" />
              <p className="text-xs font-bold text-[#022638]">Belum ada catatan untuk kategori ini.</p>
              {filter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className="text-xs font-bold text-[#0a3566] hover:underline"
                >
                  Lihat semua perubahan
                </button>
              )}
            </div>
          ) : (
            <div className="relative space-y-5 sm:space-y-7">
              {filteredNotes.length > 1 && (
                <span className="pointer-events-none absolute bottom-4 left-[11px] top-4 hidden w-px bg-slate-200 sm:block" aria-hidden="true" />
              )}

              {filteredNotes.map((note, nIdx) => {
                const items = Array.isArray(note.items) ? note.items : [];
                const grouped = TYPE_ORDER.map((type) => ({
                  type,
                  meta: PATCH_TYPE_META[type],
                  rows: items.filter((it) => (TYPE_ORDER.includes(it?.type) ? it.type : 'adjust') === type)
                })).filter((g) => g.rows.length > 0);

                const dateLabel = note.released_at
                  ? new Date(note.released_at).toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric'
                    })
                  : fmtDateRelative(note.created_at);

                const isLatest = nIdx === 0 && filter === 'all';

                return (
                  <article key={note.id} id={`patch-note-${note.id}`} className="relative flex gap-0 sm:gap-4">
                    {/* Timeline Marker (desktop only so narrow phones keep full card width) */}
                    {filteredNotes.length > 1 && (
                      <div className="relative z-10 hidden w-6 shrink-0 justify-center pt-1.5 sm:flex">
                        <span
                          className={`h-3 w-3 rounded-full border-2 border-white shadow-xs ${
                            isLatest ? 'bg-[#0a3566] ring-4 ring-[#f7ca14]/35' : 'bg-slate-300'
                          }`}
                        />
                      </div>
                    )}

                    <div
                      className={`min-w-0 flex-1 space-y-4 rounded-2xl border bg-white p-4 transition-all duration-500 sm:p-5 ${
                        highlightId === note.id
                          ? 'border-[#0a3566] ring-4 ring-[#f7ca14]/45'
                          : 'border-slate-200/90'
                      }`}
                    >
                      {/* Version + Date + Title */}
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="num rounded-lg bg-[#0a3566] px-2.5 py-0.5 text-[11px] font-extrabold text-[#f7ca14]">
                              {note.version}
                            </span>
                            {isLatest && (
                              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                Terbaru
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-medium text-slate-400">{dateLabel}</span>
                        </div>
                        <h3 className="text-[15px] font-extrabold leading-snug tracking-[-0.015em] text-[#022638] sm:text-base">
                          {note.title}
                        </h3>
                        {note.summary && (
                          <p className="text-xs leading-relaxed text-slate-500 sm:text-[13px]">
                            {note.summary}
                          </p>
                        )}
                      </div>

                      {/* Grouped Sections by Change Type — effortless to scan! */}
                      <div className="space-y-4 border-t border-slate-100 pt-4">
                        {grouped.map((group) => {
                          const Icon = group.meta.icon;
                          return (
                            <section key={group.type} className="space-y-2">
                              <div className="flex items-center gap-1.5">
                                <Icon className={`h-3.5 w-3.5 shrink-0 ${group.meta.titleCls}`} />
                                <h4 className={`text-[11px] font-extrabold uppercase tracking-wider ${group.meta.titleCls}`}>
                                  {group.meta.heading}
                                </h4>
                                <span className="num text-[10px] font-bold text-slate-400">
                                  ({group.rows.length})
                                </span>
                              </div>
                              <ul className="space-y-1.5 pl-1">
                                {group.rows.map((row, idx) => (
                                  <li key={idx} className="flex items-start gap-2.5 text-[13px] leading-relaxed text-slate-700">
                                    <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${group.meta.dot}`} aria-hidden="true" />
                                    <span className="min-w-0 break-words">{row.text}</span>
                                  </li>
                                ))}
                              </ul>
                            </section>
                          );
                        })}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Minimal Footer */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
          <span className="num text-[11px] font-medium text-slate-500">
            {notes.length} rilis · {countsByType.all} perubahan tercatat
          </span>
          <button
            type="button"
            onClick={onClose}
            className="anim-press h-9 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
