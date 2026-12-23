import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

function detectTone(msg, explicit) {
  if (explicit) return explicit;
  const s = String(msg || '').toLowerCase();
  if (/gagal|error|ditolak|salah|penuh|batas|tidak bisa/.test(s)) return 'error';
  if (/belum|tunggu|offline|dihentikan/.test(s)) return 'warning';
  if (/berhasil|terkirim|lunas|aktif|tersimpan|diperbarui|ditemukan|terdeteksi|siap|diambil|selesai|terima kasih/.test(s)) {
    return 'success';
  }
  return 'info';
}

const TONE_STYLE = {
  success: {
    wrap: 'border-emerald-400/40 bg-[#022638]/95 text-white',
    icon: 'bg-emerald-500/20 text-emerald-300',
    Icon: CheckCircle2
  },
  error: {
    wrap: 'border-rose-400/40 bg-[#2b0f18]/95 text-white',
    icon: 'bg-rose-500/20 text-rose-300',
    Icon: AlertCircle
  },
  warning: {
    wrap: 'border-[#f7ca14]/50 bg-[#022638]/95 text-white',
    icon: 'bg-[#f7ca14]/20 text-[#f7ca14]',
    Icon: AlertCircle
  },
  info: {
    wrap: 'border-[#f7ca14]/35 bg-[#022638]/95 text-white',
    icon: 'bg-[#f7ca14]/20 text-[#f7ca14]',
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
      className="pointer-events-none fixed inset-x-0 bottom-20 z-[70] flex justify-center px-4 md:bottom-6"
    >
      <div
        className={`nesstip-toast pointer-events-auto flex max-w-md items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 shadow-2xl shadow-[#022638]/30 backdrop-blur-md ${style.wrap}`}
      >
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${style.icon}`}>
          <Icon className="h-4 w-4" />
        </span>
        <span className="text-xs font-semibold leading-snug">{message}</span>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Tutup notifikasi"
            className="ml-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
