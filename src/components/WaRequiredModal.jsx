import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, ShieldCheck, X } from 'lucide-react';
import { validateWaPhone } from '../data/unnes';
import { verifyWaNumberOnline } from '../lib/nesstipApi';
import { WhatsAppIcon } from './WhatsAppIcon';

const EXIT_MS = 280;

const CONTEXT_COPY = {
  order: {
    badge: 'Wajib sebelum memesan',
    title: 'Masukkan No. WhatsApp dulu',
    desc: 'Agar driver bisa langsung menghubungimu saat menjemput atau membeli titipan.'
  },
  driver: {
    badge: 'Wajib untuk driver',
    title: 'Masukkan No. WhatsApp dulu',
    desc: 'Agar pemesan bisa menghubungimu dan sistem dapat mengirim notifikasi order baru.'
  },
  general: {
    badge: 'Langkah wajib',
    title: 'Lengkapi No. WhatsApp kamu',
    desc: 'Semua pengguna Nesstip wajib mengisi nomor WhatsApp aktif sebelum memesan atau menjadi driver.'
  }
};

export function WaRequiredModal({
  open,
  initialPhone = '',
  context = 'general',
  onSave,
  onClose,
  onExited
}) {
  const [rendered, setRendered] = useState(Boolean(open));
  const [closing, setClosing] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkingWa, setCheckingWa] = useState(false);
  const [slowHint, setSlowHint] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  const slowTimerRef = useRef(null);
  const exitTimerRef = useRef(null);
  const closingRef = useRef(false);

  const finishClose = useCallback(() => {
    closingRef.current = false;
    setRendered(false);
    setClosing(false);
    setSavedOk(false);
    onExited?.();
  }, [onExited]);

  const startExitAnimation = useCallback((notifyClose = false) => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    clearTimeout(exitTimerRef.current);
    exitTimerRef.current = setTimeout(() => {
      if (notifyClose) onClose?.();
      finishClose();
    }, EXIT_MS);
  }, [onClose, finishClose]);

  useEffect(() => {
    return () => {
      clearTimeout(slowTimerRef.current);
      clearTimeout(exitTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (open) {
      clearTimeout(exitTimerRef.current);
      closingRef.current = false;
      setRendered(true);
      setClosing(false);
      setSavedOk(false);
      setPhone(initialPhone || '');
      setError('');
      setBusy(false);
      setSlowHint(false);
      const t = setTimeout(() => inputRef.current?.focus(), 60);
      return () => {
        clearTimeout(t);
        clearTimeout(slowTimerRef.current);
      };
    }
    if (rendered && !closing) {
      startExitAnimation(false);
    }
    return undefined;
  }, [open, initialPhone, rendered, closing, startExitAnimation]);

  useEffect(() => {
    if (!open || closing) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy) startExitAnimation(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, closing, busy, startExitAnimation]);

  if (!rendered) return null;

  const copy = CONTEXT_COPY[context] || CONTEXT_COPY.general;
  const waCheck = validateWaPhone(phone);
  const valid = waCheck.ok;
  const intlPreview = valid ? waCheck.normalized : '';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy || closing) return;
    if (!waCheck.ok) {
      setError(waCheck.error || 'Masukkan nomor WhatsApp Indonesia yang valid (contoh: 081234567890).');
      return;
    }
    setBusy(true);
    setCheckingWa(true);
    setSlowHint(false);
    setError('');
    try {
      const normalizedLocal = waCheck.local;
      const onlineCheck = await verifyWaNumberOnline(normalizedLocal);
      setCheckingWa(false);
      if (onlineCheck && onlineCheck.valid === false) {
        setError(onlineCheck.message || 'Nomor WhatsApp tidak valid.');
        return;
      }
      if (onlineCheck && onlineCheck.exists === false) {
        setError(onlineCheck.message || 'Nomor ini tidak terdaftar di WhatsApp. Pastikan nomor aktif lalu coba lagi.');
        return;
      }
      clearTimeout(slowTimerRef.current);
      slowTimerRef.current = setTimeout(() => setSlowHint(true), 2500);
      await onSave(normalizedLocal);
      setSavedOk(true);
      startExitAnimation(false);
    } catch (err) {
      setError(err?.message || 'Gagal menyimpan nomor WhatsApp. Coba lagi.');
    } finally {
      clearTimeout(slowTimerRef.current);
      setCheckingWa(false);
      setSlowHint(false);
      setBusy(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy && !closing) startExitAnimation(true);
      }}
      className={`${closing ? 'anim-fade-out pointer-events-none' : 'anim-fade'} fixed inset-0 z-[110] flex items-end justify-center bg-[#022638]/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4`}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="wa-required-title"
        className={`${closing ? 'anim-dialog-out' : 'anim-dialog'} w-full max-w-md space-y-4 rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[#022638] shadow-2xl sm:rounded-3xl sm:p-6`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#25D366]/15 px-2.5 py-0.5 text-[10px] font-extrabold text-[#128C7E]">
              <WhatsAppIcon className="h-3.5 w-3.5 text-[#16A34A]" />
              {copy.badge}
            </span>
            <h2 id="wa-required-title" className="text-lg font-extrabold leading-snug text-[#022638]">
              {copy.title}
            </h2>
            <p className="text-xs leading-relaxed text-slate-600">{copy.desc}</p>
          </div>
          <button
            type="button"
            disabled={busy || closing}
            onClick={() => startExitAnimation(true)}
            aria-label="Nanti saja"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-bold text-[#022638]">No. WhatsApp aktif</span>
            <div className="relative">
              <input
                ref={inputRef}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                disabled={busy || closing}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value.replace(/[^\d+\s-]/g, '').slice(0, 18));
                  if (error) setError('');
                }}
                placeholder="0812xxxxxxxx"
                className="num h-12 w-full rounded-xl border border-slate-300 bg-[#f8fafc] px-4 pr-10 text-base font-bold tracking-wide text-[#022638] outline-none placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:border-[#0a3566] focus:bg-white disabled:opacity-70"
              />
              {valid && (
                <CheckCircle2 className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-emerald-600" />
              )}
            </div>
            {valid ? (
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                Terdeteksi: <span className="num">+{intlPreview}</span> — format valid, siap diverifikasi
              </p>
            ) : phone ? (
              <p className="text-[11px] font-semibold text-amber-700">
                {waCheck.error}
              </p>
            ) : (
              <p className="text-[11px] text-slate-500">
                Gunakan nomor seluler Indonesia aktif seperti <strong>081234567890</strong> atau <strong>6281234567890</strong>.
              </p>
            )}
          </label>

          {busy && slowHint && (
            <p className="rounded-xl bg-[#eef3f8] px-3 py-2 text-[11px] font-semibold text-[#0a3566]">
              Sedang menyimpan ke server, mohon tunggu sebentar...
            </p>
          )}

          {error && (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
              {error}
            </p>
          )}

          <p className="rounded-xl border border-slate-200 bg-[#f8fafc] px-3 py-2 text-[11px] leading-relaxed text-slate-600">
            Nomor hanya ditampilkan ke lawan transaksi di dalam pesanan aktif (dan notifikasi order bagi driver online).
          </p>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              disabled={busy || closing}
              onClick={() => startExitAnimation(true)}
              className="anim-press h-11 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              Nanti saja
            </button>
            <button
              type="submit"
              disabled={busy || closing || !valid}
              className={`anim-press flex-1 h-11 rounded-xl px-5 text-sm font-extrabold disabled:cursor-not-allowed ${
                savedOk
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#0a3566] text-[#f7ca14] hover:bg-[#022638] disabled:opacity-50'
              }`}
            >
              {savedOk ? 'Tersimpan!' : checkingWa ? 'Memeriksa WA...' : busy ? 'Menyimpan...' : 'Simpan & lanjut'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
