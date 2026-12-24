import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, Smartphone, X } from 'lucide-react';

function isStandaloneMode() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator.standalone === true
  );
}

function isIosSafari() {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  return /iphone|ipad|ipod/i.test(ua) && /safari/i.test(ua) && !/crios|fxios/i.test(ua);
}

export function InstallPwaButton({ compact = false, className = '' }) {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [installed, setInstalled] = useState(isStandaloneMode);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (installed) return undefined;
    const onPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setShowGuide(false);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [installed]);

  if (installed) return null;

  const handleClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      try {
        await deferredPrompt.userChoice;
      } finally {
        setDeferredPrompt(null);
      }
      return;
    }
    setShowGuide(true);
  };

  const ios = isIosSafari();

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Install aplikasi Nesstip di HP / laptop"
        className={`anim-press inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap font-extrabold ${
          compact
            ? 'h-9 rounded-xl border border-[#0a3566]/20 bg-[#e9eff6] px-2.5 text-[11px] text-[#0a3566] hover:bg-[#dce6f2]'
            : 'h-9 rounded-full border border-[#0a3566]/20 bg-white px-3.5 text-xs text-[#0a3566] hover:bg-[#e9eff6]'
        } ${className}`}
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span className={compact ? 'hidden sm:inline' : ''}>Install App</span>
      </button>

      {showGuide && typeof document !== 'undefined' && createPortal(
        <div
          className="anim-fade fixed inset-0 z-[100] flex items-end justify-center bg-[#022638]/60 p-4 backdrop-blur-xs sm:items-center"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
        >
          <div className="anim-dialog w-full max-w-sm space-y-4 rounded-3xl bg-white p-5 text-[#022638] shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <img
                  src="/logo-unnes-icon-192.png"
                  alt="Nesstip"
                  className="h-11 w-11 rounded-2xl border border-slate-200 object-contain p-1"
                />
                <div>
                  <h3 className="text-sm font-extrabold">Install Nesstip di HP</h3>
                  <p className="text-[11px] text-slate-500">Buka lebih cepat seperti aplikasi</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Tutup"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {ios ? (
              <ol className="space-y-2 rounded-2xl bg-[#f5f7fa] p-3.5 text-xs leading-relaxed text-[#333333]">
                <li className="flex items-start gap-2">
                  <Share className="mt-0.5 h-4 w-4 shrink-0 text-[#0a3566]" />
                  <span>Ketuk ikon <strong>Bagikan (Share)</strong> di bagian bawah Safari.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#0a3566]" />
                  <span>Pilih <strong>Tambah ke Layar Utama (Add to Home Screen)</strong>, lalu tekan <strong>Tambah</strong>.</span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2 rounded-2xl bg-[#f5f7fa] p-3.5 text-xs leading-relaxed text-[#333333]">
                <li className="flex items-start gap-2">
                  <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#0a3566]" />
                  <span>Ketuk ikon menu <strong>⋮</strong> di pojok kanan atas Chrome/Edge.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Download className="mt-0.5 h-4 w-4 shrink-0 text-[#0a3566]" />
                  <span>Pilih <strong>Install aplikasi</strong> atau <strong>Tambahkan ke layar utama</strong>.</span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="anim-press h-10 w-full rounded-xl bg-[#0a3566] text-xs font-extrabold text-[#f7ca14]"
            >
              Mengerti
            </button>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
