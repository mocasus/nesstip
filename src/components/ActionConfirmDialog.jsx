import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export function ActionConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Ya, lanjutkan',
  cancelLabel = 'Batal',
  tone = 'navy', // 'navy' | 'emerald' | 'rose' | 'amber'
  busy = false,
  onConfirm,
  onCancel,
  children
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy) onCancel?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onCancel]);

  if (!open || typeof document === 'undefined') return null;

  const btnCls =
    tone === 'rose'
      ? 'bg-rose-600 text-white hover:bg-rose-700'
      : tone === 'emerald'
        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
        : tone === 'amber'
          ? 'bg-[#f7ca14] text-[#022638] hover:bg-[#f8ce31]'
          : 'bg-[#0a3566] text-[#f7ca14] hover:bg-[#022638]';

  return createPortal(
    <div
      role="presentation"
      onClick={() => !busy && onCancel?.()}
      className="anim-fade fixed inset-0 z-[150] flex items-end justify-center bg-[#022638]/65 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="anim-dialog w-full max-w-sm space-y-4 rounded-3xl bg-white p-5 text-[#022638] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-base font-extrabold leading-snug">{title}</h3>
            {description && (
              <p className="text-xs leading-relaxed text-slate-600">{description}</p>
            )}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Tutup dialog"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {children}

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="h-10 flex-1 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`anim-press h-10 flex-1 rounded-xl text-xs font-extrabold disabled:opacity-60 ${btnCls}`}
          >
            {busy ? 'Memproses...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
