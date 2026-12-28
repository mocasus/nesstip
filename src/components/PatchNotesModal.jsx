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
    cls: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    icon: PlusCircle
  },
  fixing: {
    label: 'Fixing',
    cls: 'border-sky-200 bg-sky-50 text-sky-800',
    icon: Wrench
  },
  adjust: {
    label: 'Adjust',
    cls: 'border-amber-200 bg-[#fff9db] text-[#755800]',
    icon: SlidersHorizontal
  },
  remove: {
    label: 'Remove',
    cls: 'border-rose-200 bg-rose-50 text-rose-700',
    icon: MinusCircle
  },
  security: {
    label: 'Security',
    cls: 'border-[#0a3566]/20 bg-[#eef3f8] text-[#0a3566]',
    icon: ShieldCheck
  }
};

export function PatchNotesModal({ open, notes = [], loading = false, onClose }) {
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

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

  return createPortal(
    <div
      onClick={(e) => e.target === e.currentTarget && onClose?.()}
      className="anim-fade fixed inset-0 z-[160] flex items-end justify-center bg-[#022638]/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Patch Notes & Pembaruan Nesstip"
        className="anim-dialog flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white text-[#022638] shadow-2xl sm:rounded-3xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 px-5 py-4">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0a3566] text-[#f7ca14] shadow-xs">
              <ScrollText className="h-4 w-4" />
            </span>
            <div className="space-y-0.5">
              <h2 className="text-base font-extrabold tracking-tight text-[#022638]">
                Patch Notes &amp; Changelog
              </h2>
              <p className="text-xs text-slate-500">
                Daftar fitur baru, perbaikan bug, penyesuaian, dan penghapusan di Nesstip.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup patch notes"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Category Filter Pills */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-slate-100 bg-slate-50/70 px-5 py-2.5 [scrollbar-width:none]">
          {[
            { id: 'all', label: 'Semua' },
            { id: 'new', label: 'New' },
            { id: 'fixing', label: 'Fixing' },
            { id: 'adjust', label: 'Adjust' },
            { id: 'remove', label: 'Remove' },
            { id: 'security', label: 'Security' }
          ].map((f) => {
            const meta = f.id !== 'all' ? PATCH_TYPE_META[f.id] : null;
            const Icon = meta?.icon;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`anim-press inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 text-[11px] font-bold transition-colors ${
                  filter === f.id
                    ? 'bg-[#0a3566] text-[#f7ca14]'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                {Icon && <Icon className="h-3 w-3" />}
                <span>{f.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {loading ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <div key={i} className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-slate-50" />
              ))}
            </div>
          ) : filteredNotes.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-10 text-center">
              <ScrollText className="h-6 w-6 text-slate-400" />
              <p className="text-xs font-bold text-[#022638]">Belum ada catatan untuk kategori ini.</p>
            </div>
          ) : (
            filteredNotes.map((note, nIdx) => {
              const items = Array.isArray(note.items) ? note.items : [];
              const dateLabel = note.released_at
                ? new Date(note.released_at).toLocaleDateString('id-ID', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric'
                  })
                : '';
              return (
                <article
                  key={note.id}
                  className={`space-y-3 rounded-2xl border p-4 shadow-2xs ${
                    nIdx === 0 ? 'border-[#0a3566]/20 bg-[#f8fbff]' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="num rounded-full bg-[#0a3566] px-2.5 py-0.5 text-[11px] font-extrabold text-[#f7ca14]">
                        {note.version}
                      </span>
                      {nIdx === 0 && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                          Terbaru
                        </span>
                      )}
                      <h3 className="text-sm font-extrabold text-[#022638]">{note.title}</h3>
                    </div>
                    <span className="text-[11px] font-medium text-slate-400">
                      {dateLabel || fmtDateRelative(note.created_at)}
                    </span>
                  </div>

                  {note.summary && (
                    <p className="text-xs leading-relaxed text-slate-600">{note.summary}</p>
                  )}

                  {items.length > 0 && (
                    <ul className="space-y-2 border-t border-slate-200/70 pt-3">
                      {items.map((it, idx) => {
                        const meta = PATCH_TYPE_META[it?.type] || PATCH_TYPE_META.adjust;
                        const Icon = meta.icon;
                        return (
                          <li key={idx} className="flex items-start gap-2.5 text-xs">
                            <span
                              className={`mt-0.5 inline-flex w-[78px] shrink-0 items-center justify-center gap-1 rounded-md border px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide ${meta.cls}`}
                            >
                              <Icon className="h-3 w-3 shrink-0" />
                              {meta.label}
                            </span>
                            <span className="leading-relaxed text-[#022638]">{it?.text}</span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
