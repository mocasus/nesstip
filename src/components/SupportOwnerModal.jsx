import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Coffee, Download, Heart, QrCode, ShieldCheck, X } from 'lucide-react';
import { fmtRp } from '../data/unnes';
import { fetchOwnerDonationSettings } from '../lib/nesstipApi';
import {
  buildDynamicQris,
  getEnvDefaultQrisPayload,
  isValidQrisPayload,
  renderQrDataUrl
} from '../lib/qris';

const PRESET_AMOUNTS = [5000, 10000, 20000, 50000];
const SAFE_IMG_URL_RE = /^(?:https?:\/\/|data:image\/)/i;

export function SupportOwnerModal({ open, profile = null, onClose }) {
  const [settings, setSettings] = useState({ qris_payload: '', qris_url: '', support_url: '', note: '' });
  const [loading, setLoading] = useState(false);
  const [amount, setAmount] = useState(10000);
  const [customText, setCustomText] = useState('10000');
  const [thanked, setThanked] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    setThanked(false);
    setImgFailed(false);
    setLoading(true);
    let active = true;
    fetchOwnerDonationSettings()
      .then((res) => {
        if (active && res) setSettings(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      active = false;
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const adminFallback = profile?.role === 'admin' ? profile : null;

  const qrResult = useMemo(() => {
    const cleanAmount = Math.max(1000, Math.round(Number(amount) || 0));
    const candidates = [
      String(settings.qris_payload || '').trim(),
      String(adminFallback?.qris_payload || '').trim(),
      String(import.meta.env?.VITE_OWNER_QRIS_PAYLOAD || '').trim(),
      getEnvDefaultQrisPayload()
    ];
    for (const payload of candidates) {
      if (payload && isValidQrisPayload(payload)) {
        try {
          const built = buildDynamicQris(payload, cleanAmount);
          const payloadStr = typeof built === 'string' ? built : built.payload;
          const merchant = typeof built === 'object' ? String(built.merchantName || '').trim() : '';
          return {
            dataUrl: renderQrDataUrl(payloadStr, 6, 3),
            merchant: merchant || 'QRIS Owner Nesstip',
            amount: cleanAmount,
            isDynamic: true
          };
        } catch {
          // continue fallback
        }
      }
    }
    const fallbackUrl = [settings.qris_url, adminFallback?.qris_url]
      .map((u) => String(u || '').trim())
      .find((u) => SAFE_IMG_URL_RE.test(u));
    if (fallbackUrl) {
      return {
        dataUrl: fallbackUrl,
        merchant: 'QRIS Owner Nesstip',
        amount: cleanAmount,
        isDynamic: false
      };
    }
    return null;
  }, [settings.qris_payload, settings.qris_url, adminFallback?.qris_payload, adminFallback?.qris_url, amount]);

  useEffect(() => {
    setImgFailed(false);
  }, [qrResult?.dataUrl]);

  if (!open || typeof document === 'undefined') return null;

  const pickPreset = (val) => {
    setAmount(val);
    setCustomText(String(val));
  };

  const displayAmount = Math.max(1000, Number(amount) || 0);
  const showQr = Boolean(qrResult && !imgFailed);

  return createPortal(
    <div
      onClick={(e) => e.target === e.currentTarget && onClose?.()}
      className="anim-fade fixed inset-0 z-[160] flex items-end justify-center bg-[#022638]/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Dukung perawatan Nesstip"
        className="anim-dialog flex max-h-[92dvh] w-full max-w-[400px] flex-col overflow-hidden rounded-t-3xl bg-white text-[#022638] shadow-2xl sm:rounded-3xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#fff6cf] text-[#0a3566]">
              <Coffee className={`h-[18px] w-[18px] transition-transform duration-300 ${thanked ? 'scale-110 text-rose-600' : ''}`} />
            </span>
            <div>
              <h2 className="text-[15px] font-extrabold leading-tight tracking-tight text-[#022638]">
                Dukung Nesstip
              </h2>
              <p className="text-[11px] font-medium text-slate-500">
                Sukarela · biaya server &amp; perawatan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <p className="text-xs leading-relaxed text-slate-600">
            {settings.note ||
              'Nesstip gratis dipakai dengan 0% potongan driver. Dukunganmu membantu biaya server, domain, dan perawatan web.'}
          </p>

          {/* Nominal */}
          <div className="space-y-2">
            <div className="grid grid-cols-4 gap-1.5">
              {PRESET_AMOUNTS.map((val) => {
                const active = Number(amount) === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => pickPreset(val)}
                    className={`anim-press num h-9 rounded-xl border text-[11px] font-extrabold transition-colors ${
                      active
                        ? 'border-[#0a3566] bg-[#0a3566] text-[#f7ca14]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {val / 1000}rb
                  </button>
                );
              })}
            </div>
            <label className="relative flex items-center">
              <span className="pointer-events-none absolute left-3 text-xs font-bold text-slate-400">Rp</span>
              <input
                type="text"
                inputMode="numeric"
                value={customText}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '').slice(0, 8);
                  setCustomText(digits);
                  setAmount(Number(digits) || 0);
                }}
                placeholder="Nominal bebas (min. 1.000)"
                className="num h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm font-extrabold text-[#022638] outline-none transition-colors focus:border-[#0a3566] focus:bg-white"
              />
            </label>
          </div>

          {/* QRIS Display */}
          {loading && !showQr ? (
            <div className="flex h-64 items-center justify-center rounded-2xl border border-slate-100 bg-slate-50">
              <div className="h-44 w-44 animate-pulse rounded-xl bg-slate-200/70" />
            </div>
          ) : showQr ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-4 text-center">
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold tracking-wide text-[#0a3566]">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                <span>NESSTIP</span>
                <span className="font-semibold text-slate-400">·</span>
                <span className="num text-[#0a3566]">
                  {qrResult.isDynamic ? fmtRp(qrResult.amount) : fmtRp(displayAmount)}
                </span>
              </div>

              <div className="rounded-xl border border-slate-100 bg-white p-2">
                <img
                  src={qrResult.dataUrl}
                  alt="QRIS Donasi Nesstip"
                  onError={() => setImgFailed(true)}
                  className="h-48 w-48 object-contain"
                />
              </div>

              <div className="space-y-0.5">
                <p className="text-[11px] font-semibold text-slate-500">
                  Penerima QRIS: <span className="font-bold text-[#022638]">{qrResult.merchant}</span>
                </p>
                <p className="text-[10px] text-slate-400">
                  {qrResult.isDynamic
                    ? 'Nominal terisi otomatis di e-wallet & m-Banking.'
                    : 'QRIS statis — masukkan nominal manual saat scan.'}
                </p>
              </div>

              <div className="flex w-full gap-2 pt-0.5">
                <a
                  href={qrResult.dataUrl}
                  download={`QRIS-Donasi-Nesstip-${qrResult.amount}.${qrResult.isDynamic ? 'gif' : 'png'}`}
                  onClick={() => setThanked(true)}
                  className="anim-press inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-[11px] font-bold text-[#0a3566] hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" /> Simpan QR
                </a>
                <button
                  type="button"
                  onClick={() => setThanked(true)}
                  className={`anim-press inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-[11px] font-extrabold transition-colors ${
                    thanked
                      ? 'border border-rose-200 bg-rose-50 text-rose-700'
                      : 'bg-[#0a3566] text-[#f7ca14] hover:bg-[#022638]'
                  }`}
                >
                  <Heart className={`h-3.5 w-3.5 ${thanked ? 'anim-badge-pop fill-rose-500 text-rose-500' : ''}`} />
                  {thanked ? 'Terima kasih!' : 'Sudah dukung'}
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
              <QrCode className="mx-auto mb-2 h-6 w-6 text-slate-400" />
              <p className="font-semibold text-slate-600">QRIS admin belum tersedia.</p>
              <p className="mt-1 text-[11px] text-slate-400">
                Pastikan QRIS dinamis sudah diupload di Profil Admin.
              </p>
            </div>
          )}

          <p className="text-center text-[10px] text-slate-400">
            Gratis selamanya · tidak ada kewajiban donasi.
          </p>
        </div>
      </div>
    </div>,
    document.body
  );
}
