import { AlertTriangle, RotateCw, X } from 'lucide-react';

export function GeoHelpNotice({ info, onRetry, onDismiss, compact = false }) {
  if (!info) return null;
  const isDenied = info.code === 'denied' || info.code === 'insecure';

  return (
    <div
      role="alert"
      className={`anim-fade rounded-xl border p-3 text-xs ${
        isDenied
          ? 'border-amber-300 bg-[#fff9db] text-[#5e4700]'
          : 'border-slate-200 bg-slate-50 text-slate-700'
      }`}
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${isDenied ? 'text-amber-600' : 'text-slate-500'}`} />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <strong className="font-extrabold text-[#022638]">{info.title}</strong>
            {onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Tutup panduan lokasi"
                className="rounded p-0.5 text-slate-500 hover:bg-black/5"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <p className="leading-relaxed">{info.message}</p>
          {isDenied && !compact && (
            <ul className="list-disc space-y-0.5 pl-4 text-[11px] opacity-90">
              <li><strong>Chrome Android:</strong> Ikon setelan di URL bar → Izin → Lokasi → Izinkan.</li>
              <li><strong>Safari iPhone:</strong> Tombol <code>AA</code> / setelan situs → Lokasi → Izinkan.</li>
              <li><strong>Laptop / PC:</strong> Pastikan layanan Lokasi Windows/macOS juga aktif.</li>
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="anim-press inline-flex h-7 items-center gap-1 rounded-lg bg-[#0a3566] px-2.5 text-[11px] font-extrabold text-[#f7ca14]"
              >
                <RotateCw className="h-3 w-3" /> Coba lagi
              </button>
            )}
            <span className="text-[11px] font-medium opacity-80">
              Tetap bisa pilih titik manual di peta atau paste link Google Maps.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
