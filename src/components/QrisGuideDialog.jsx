import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, HelpCircle, QrCode, Smartphone, Upload, X, XCircle } from 'lucide-react';

const APP_TIPS = [
  { app: 'DANA', tip: 'Saya → QRIS / Kode QR → Unduh' },
  { app: 'GoPay', tip: 'Terima → QRIS → Simpan Gambar' },
  { app: 'ShopeePay', tip: 'QRIS → Download / Screenshot' },
  { app: 'OVO', tip: 'QR Code → Unduh ke Galeri' },
  { app: 'm-Banking', tip: 'QRIS Terima Dana → Simpan' }
];

const STEPS = [
  {
    n: '1',
    title: 'Simpan gambar QRIS asli',
    desc: 'Gunakan tombol Unduh/Simpan di aplikasi e-wallet atau m-Banking (lebih tajam daripada screenshot).'
  },
  {
    n: '2',
    title: 'Sisakan bingkai putih di sekeliling QR',
    desc: 'Jika melakukan crop, jangan memotong tepi putih atau 3 kotak sudut QR — sistem butuh garis tepi utuh.'
  },
  {
    n: '3',
    title: 'Upload langsung (tanpa edit/filter)',
    desc: 'Jangan kirim ulang lewat kompresi rendah, jangan diberi stiker, watermark, atau coretan di atas kotak QR.'
  },
  {
    n: '4',
    title: 'Pastikan muncul badge hijau valid',
    desc: 'Setelah upload, sistem memvalidasi EMVCo + CRC16. Jika valid, langsung muncul nama merchant & siap dipakai dinamis.'
  }
];

export function QrisGuideDialog({ open, onClose, onPickFile, errorText = '' }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="anim-fade fixed inset-0 z-50 flex items-end justify-center bg-[#022638]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="qris-guide-title"
    >
      <div className="anim-dialog flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#0a3566] text-[#f7ca14]">
              <QrCode className="h-5 w-5" />
            </span>
            <div>
              <h2 id="qris-guide-title" className="text-base font-extrabold text-[#022638]">
                Cara Upload QRIS yang Benar
              </h2>
              <p className="text-xs text-slate-500">
                Supaya otomatis terbaca &amp; berubah jadi QRIS Dinamis nominal pas.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan QRIS"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="space-y-3 overflow-y-auto px-5 py-3.5 text-xs">
          {errorText && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 font-semibold leading-relaxed text-rose-800">
              <strong className="block text-rose-900">Kenapa upload tadi ditolak?</strong>
              {errorText}
            </div>
          )}

          {/* Do vs Don't */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-2.5">
              <div className="mb-1 flex items-center gap-1.5 font-extrabold text-emerald-900">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>Yang diterima</span>
              </div>
              <ul className="space-y-0.5 text-[11px] leading-relaxed text-emerald-900/85">
                <li>• File asli hasil <strong>Unduh</strong> / screenshot tajam</li>
                <li>• Posisi lurus &amp; bingkai putih utuh</li>
                <li>• Format QRIS Indonesia resmi (EMVCo)</li>
              </ul>
            </div>

            <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-2.5">
              <div className="mb-1 flex items-center gap-1.5 font-extrabold text-rose-900">
                <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>Otomatis ditolak</span>
              </div>
              <ul className="space-y-0.5 text-[11px] leading-relaxed text-rose-900/85">
                <li>• Foto layar HP lain / silau / buram</li>
                <li>• Kotak QR terpotong atau miring</li>
                <li>• Link biasa / QR WiFi / kode diedit</li>
              </ul>
            </div>
          </div>

          {/* 4 Steps */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
              <HelpCircle className="h-3.5 w-3.5 text-[#0a3566]" />
              <span>4 Langkah Upload</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {STEPS.map((s) => (
                <div
                  key={s.n}
                  className="flex items-start gap-2.5 rounded-2xl border border-slate-200/80 bg-[#f8fafc] p-2.5"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0a3566] text-[10px] font-extrabold text-[#f7ca14]">
                    {s.n}
                  </span>
                  <div className="space-y-0.5">
                    <div className="text-[11px] font-extrabold text-[#022638]">{s.title}</div>
                    <p className="text-[10.5px] leading-relaxed text-slate-600">{s.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Where to find QRIS in popular apps */}
          <div className="space-y-1.5 rounded-2xl border border-[#0a3566]/10 bg-[#f4f7fb] p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#0a3566]">
              <Smartphone className="h-3.5 w-3.5" />
              <span>Lokasi tombol unduh QRIS</span>
            </div>
            <div className="space-y-1">
              {APP_TIPS.map((item) => (
                <div
                  key={item.app}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-2.5 py-1.5 text-[11px]"
                >
                  <span className="font-extrabold text-[#022638]">{item.app}</span>
                  <span className="text-slate-600">{item.tip}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-white px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="anim-press h-10 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            Mengerti
          </button>
          {onPickFile && (
            <button
              type="button"
              onClick={() => {
                onClose?.();
                onPickFile();
              }}
              className="anim-press inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Pilih Foto QRIS</span>
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
