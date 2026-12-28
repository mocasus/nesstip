import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Coffee, Download, ExternalLink, Heart, QrCode, Server, X } from 'lucide-react';
import { fmtRp } from '../data/unnes';
import { fetchOwnerDonationSettings } from '../lib/nesstipApi';
import {
  buildDynamicQris,
  getEnvDefaultQrisPayload,
  isValidQrisPayload,
  renderQrDataUrl
} from '../lib/qris';

const PRESET_AMOUNTS = [5000, 10000, 20000, 50000];

export function SupportOwnerModal({ open, onClose }) {
  const [settings, setSettings] = useState({ qris_payload: '', qris_url: '', support_url: '', note: '' });
  const [loading, setLoading] = useState(false);
  const [amount, setAmount] = useState(10000);
  const [customText, setCustomText] = useState('10000');
  const [thanked, setThanked] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    setThanked(false);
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

  const qrResult = useMemo(() => {
    const cleanAmount = Math.max(1000, Math.round(Number(amount) || 0));
    const candidates = [
      String(settings.qris_payload || '').trim(),
      String(import.meta.env?.VITE_OWNER_QRIS_PAYLOAD || '').trim(),
      getEnvDefaultQrisPayload()
    ];
    for (const payload of candidates) {
      if (payload && isValidQrisPayload(payload)) {
        try {
          const built = buildDynamicQris(payload, cleanAmount);
          const payloadStr = typeof built === 'string' ? built : built.payload;
          const merchant = typeof built === 'object' ? built.merchantName : 'Owner Nesstip';
          return {
            dataUrl: renderQrDataUrl(payloadStr, 6, 3),
            merchant,
            amount: cleanAmount,
            isDynamic: true
          };
        } catch {
          // continue fallback
        }
      }
    }
    if (settings.qris_url && /^https?:\/\//i.test(settings.qris_url)) {
      return {
        dataUrl: settings.qris_url,
        merchant: 'Owner Nesstip',
        amount: cleanAmount,
        isDynamic: false
      };
    }
    return null;
  }, [settings.qris_payload, settings.qris_url, amount]);

  if (!open || typeof document === 'undefined') return null;

  const pickPreset = (val) => {
    setAmount(val);
    setCustomText(String(val));
  };

  return createPortal(
    <div
      onClick={(e) => e.target === e.currentTarget && onClose?.()}
      className="anim-fade fixed inset-0 z-[160] flex items-end justify-center bg-[#022638]/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Dukung perawatan Nesstip"
        className="anim-dialog flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white text-[#022638] shadow-2xl sm:rounded-3xl"
      >
        {/* Calm Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#fff6cf] text-[#0a3566]">
              <Coffee className={`h-5 w-5 transition-transform duration-300 ${thanked ? 'scale-110 text-rose-600' : ''}`} />
            </span>
            <div className="space-y-0.5">
              <h2 className="text-base font-extrabold tracking-tight text-[#022638]">
                Dukung Nesstip
              </h2>
              <p className="text-[11px] font-semibold text-slate-500">
                100% sukarela · opsional
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="flex items-start gap-2.5 rounded-2xl border border-slate-100 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600">
            <Server className="mt-0.5 h-4 w-4 shrink-0 text-[#0a3566]" />
            <p>
              {settings.note ||
                'Nesstip gratis dipakai tanpa potongan 0% untuk driver. Dukunganmu membantu biaya server, domain, notifikasi, dan perawatan web.'}
            </p>
          </div>

          {/* Preset Nominal */}
          <div className="space-y-2">
            <span className="block text-[11px] font-bold text-[#022638]">Pilih nominal dukungan</span>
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
                className="num h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm font-extrabold text-[#022638] outline-none focus:border-[#0a3566] focus:bg-white"
              />
            </label>
          </div>

          {/* QRIS Card */}
          {loading ? (
            <div className="h-52 animate-pulse rounded-2xl border border-slate-200 bg-slate-50" />
          ) : qrResult ? (
            <div className="flex flex-col items-center gap-2.5 rounded-2xl border border-slate-200 bg-[#f8fafc] p-4 text-center">
              <div className="rounded-2xl bg-white p-3 shadow-xs">
                <img
                  src={qrResult.dataUrl}
                  alt="QRIS Donasi Owner Nesstip"
                  className="h-44 w-44 object-contain"
                />
              </div>
              <div className="space-y-0.5">
                <div className="text-[11px] font-bold text-slate-500">{qrResult.merchant}</div>
                <div className="num text-lg font-extrabold text-[#0a3566]">
                  {qrResult.isDynamic ? fmtRp(qrResult.amount) : `Bebas (${fmtRp(qrResult.amount)})`}
                </div>
                <p className="text-[10px] text-slate-500">
                  {qrResult.isDynamic
                    ? 'QRIS dinamis — nominal otomatis terisi di DANA, GoPay, OVO, m-Banking.'
                    : 'QRIS statis — masukkan nominal sesuai keinginanmu.'}
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {qrResult.isDynamic && (
                  <a
                    href={qrResult.dataUrl}
                    download={`Donasi-Nesstip-${qrResult.amount}.gif`}
                    onClick={() => setThanked(true)}
                    className="anim-press inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-bold text-[#0a3566] hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" /> Simpan QRIS
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setThanked(true)}
                  className={`anim-press inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[11px] font-extrabold transition-colors ${
                    thanked
                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                      : 'bg-[#0a3566] text-[#f7ca14]'
                  }`}
                >
                  <Heart className={`h-3.5 w-3.5 ${thanked ? 'fill-rose-500 text-rose-500 anim-badge-pop' : ''}`} />
                  {thanked ? 'Terima kasih banyak!' : 'Sudah dukung'}
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-xs text-slate-500">
              <QrCode className="mx-auto mb-2 h-6 w-6 text-slate-400" />
              QRIS donasi belum dipasang oleh owner. Terima kasih sudah menggunakan Nesstip!
            </div>
          )}

          {settings.support_url && /^https?:\/\//i.test(settings.support_url) && (
            <a
              href={settings.support_url}
              target="_blank"
              rel="noreferrer"
              className="anim-press inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[#0a3566]/20 bg-[#eef3f8] text-xs font-extrabold text-[#0a3566] hover:bg-[#dce6f2]"
            >
              <span>Dukung lewat tautan eksternal</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}

          <p className="text-center text-[10px] text-slate-400">
            Tidak wajib sama sekali — memakai Nesstip tetap gratis selamanya.
          </p>
        </div>
      </div>
    </div>,
    document.body
  );
}
