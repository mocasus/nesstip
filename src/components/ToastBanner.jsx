import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

function detectTone(msg, explicit) {
  if (explicit) return explicit;
  const s = String(msg || '').toLowerCase();
  if (/gagal|error|ditolak|salah|penuh|batas|tidak bisa/.test(s)) return 'error';
  if (/belum|tunggu|offline|dihentikan|kalah cepat|dibatalkan|sanksi/.test(s)) return 'warning';
  if (/berhasil|terkirim|lunas|aktif|tersimpan|diperbarui|ditemukan|terdeteksi|siap|diambil|selesai|terima kasih/.test(s)) {
    return 'success';
  }
  return 'info';
}

const TONE_STYLE = {
  success: {
    wrap: 'border-emerald-200 bg-white text-[#022638]',
    icon: 'bg-emerald-50 text-emerald-600',
    bar: 'bg-emerald-500',
    Icon: CheckCircle2
  },
  error: {
    wrap: 'border-rose-200 bg-white text-[#022638]',
    icon: 'bg-rose-50 text-rose-600',
    bar: 'bg-rose-500',
    Icon: AlertCircle
  },
  warning: {
    wrap: 'border-amber-300 bg-[#fffdf2] text-[#022638]',
    icon: 'bg-amber-100 text-amber-700',
    bar: 'bg-[#f7ca14]',
    Icon: AlertTriangle
  },
  info: {
    wrap: 'border-[#0a3566]/20 bg-white text-[#022638]',
    icon: 'bg-[#e9eff6] text-[#0a3566]',
    bar: 'bg-[#0a3566]',
    Icon: Info
  }
};

export function ToastBanner({ toast, onDismiss }) {
  if (!toast) return null;
  const message = typeof toast === 'string' ? toast : toast.message;
  if (!message) return null;
  const tone = detectTone(message, typeof toast === 'object' ? toast.tone : undefined);
  const style = TONE_STYLE[tone] || TONE_STYLE.info;
  const Icon = style.Icon;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[max(1rem,env(safe-area-inset-top))] z-[140] flex justify-center px-4"
    >
      <div
        key={message}
        className={`nesstip-toast pointer-events-auto relative flex w-full max-w-sm items-center gap-3 overflow-hidden rounded-2xl border px-3.5 py-3 shadow-xl shadow-[#022638]/12 ${style.wrap}`}
      >
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${style.icon}`}>
          <Icon className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1 text-xs font-bold leading-snug">{message}</span>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Tutup notifikasi"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
        <span className={`toast-progress absolute bottom-0 left-0 h-[3px] w-full ${style.bar}`} />
      </div>
    </div>
  );
}
