import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';

function isStandaloneMode() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator.standalone === true
  );
}

function isIosDevice() {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isTouchMac = window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1;
  return /iphone|ipad|ipod/i.test(ua) || isTouchMac;
}

function isIosNonSafari() {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  return isIosDevice() && /crios|fxios|edgios|opios/i.test(ua);
}

export function InstallPwaButton({ compact = false, className = '' }) {
  const [deferredPrompt, setDeferredPrompt] = useState(() =>
    typeof window !== 'undefined' ? window.__nesstipDeferredInstallPrompt || null : null
  );
  const [installed, setInstalled] = useState(isStandaloneMode);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (installed) return undefined;
    const syncGlobal = () => {
      if (window.__nesstipDeferredInstallPrompt) {
        setDeferredPrompt(window.__nesstipDeferredInstallPrompt);
      }
    };
    const onPrompt = (e) => {
      e.preventDefault();
      window.__nesstipDeferredInstallPrompt = e;
      setDeferredPrompt(e);
    };
    const onInstalled = () => {
      window.__nesstipDeferredInstallPrompt = null;
      setInstalled(true);
      setDeferredPrompt(null);
      setShowGuide(false);
    };
    syncGlobal();
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('nesstip:pwa-prompt-ready', syncGlobal);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('nesstip:pwa-prompt-ready', syncGlobal);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [installed]);

  // Lock background scroll cleanly while guide sheet is open
  useEffect(() => {
    if (!showGuide || typeof document === 'undefined') return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [showGuide]);

  if (installed) return null;

  const handleClick = async () => {
    const promptEvent = deferredPrompt || (typeof window !== 'undefined' ? window.__nesstipDeferredInstallPrompt : null);
    if (promptEvent) {
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        window.__nesstipDeferredInstallPrompt = null;
        setDeferredPrompt(null);
        if (choice?.outcome === 'accepted') {
          setInstalled(true);
        }
        return;
      } catch {
        window.__nesstipDeferredInstallPrompt = null;
        setDeferredPrompt(null);
      }
    }
    setShowGuide(true);
  };

  const ios = isIosDevice();
  const iosAltBrowser = isIosNonSafari();
  const canOneTap = Boolean(deferredPrompt);

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title={canOneTap ? 'Langsung tambahkan Nesstip ke layar utama' : 'Install aplikasi Nesstip di HP / laptop'}
        className={`anim-press inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap font-extrabold ${
          compact
            ? canOneTap
              ? 'h-9 rounded-xl bg-[#0a3566] px-2.5 text-[11px] text-[#f7ca14] hover:bg-[#022638]'
              : 'h-9 rounded-xl border border-[#0a3566]/20 bg-[#e9eff6] px-2.5 text-[11px] text-[#0a3566] hover:bg-[#dce6f2]'
            : canOneTap
              ? 'h-9 rounded-full bg-[#0a3566] px-3.5 text-xs text-[#f7ca14] hover:bg-[#022638]'
              : 'h-9 rounded-full border border-[#0a3566]/20 bg-white px-3.5 text-xs text-[#0a3566] hover:bg-[#e9eff6]'
        } ${className}`}
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span className={compact ? 'hidden sm:inline' : ''}>
          {canOneTap ? 'Tambahkan' : 'Install App'}
        </span>
      </button>

      {showGuide && typeof document !== 'undefined' && createPortal(
        <div
          role="presentation"
          onClick={() => setShowGuide(false)}
          className="fixed inset-0 z-[160] flex items-end justify-center bg-[#022638]/70 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-guide-title"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85dvh] w-full max-w-sm space-y-4 overflow-y-auto rounded-3xl bg-white p-5 text-[#022638] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <img
                  src="/logo-unnes-icon-192.png"
                  alt="Nesstip"
                  className="h-11 w-11 shrink-0 rounded-2xl border border-slate-200 object-contain p-1"
                />
                <div className="min-w-0">
                  <h3 id="pwa-guide-title" className="text-sm font-extrabold">
                    Tambahkan Nesstip ke {ios ? 'iPhone / iPad' : 'Layar Utama'}
                  </h3>
                  <p className="text-[11px] text-slate-500">Buka instan seperti aplikasi native</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Tutup panduan install"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {ios ? (
              <ol className="space-y-2.5 rounded-2xl bg-[#f5f7fa] p-3.5 text-xs leading-relaxed text-[#333333]">
                {iosAltBrowser && (
                  <li className="rounded-xl bg-[#fff6cf] px-3 py-2 text-[11px] font-semibold text-[#755800]">
                    Di iPhone, Apple mewajibkan tambah layar utama lewat menu <strong>Bagikan</strong> di Safari/Chrome iOS.
                  </li>
                )}
                <li className="flex items-start gap-2.5">
                  <Share className="mt-0.5 h-4 w-4 shrink-0 text-[#0a3566]" />
                  <span>Ketuk ikon <strong>Bagikan (Share)</strong> — kotak dengan panah ke atas.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <PlusSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#0a3566]" />
                  <span>Geser ke bawah, pilih <strong>Tambah ke Layar Utama</strong>, lalu ketuk <strong>Tambah</strong>.</span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 rounded-2xl bg-[#f5f7fa] p-3.5 text-xs leading-relaxed text-[#333333]">
                <li className="rounded-xl bg-[#eef3f8] px-3 py-2 text-[11px] font-medium text-[#0a3566]">
                  Dialog install otomatis belum tersedia di browser ini (biasanya muncul di Chrome/Edge Android &amp; desktop, bukan browser in-app WA/IG).
                </li>
                <li className="flex items-start gap-2.5">
                  <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#0a3566]" />
                  <span>Buka lewat <strong>Chrome / Edge</strong> lalu ketuk ikon install di address bar atau menu <strong>⋮</strong>.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Download className="mt-0.5 h-4 w-4 shrink-0 text-[#0a3566]" />
                  <span>Pilih <strong>Install aplikasi</strong> atau <strong>Tambahkan ke layar utama</strong>.</span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="anim-press h-11 w-full rounded-xl bg-[#0a3566] text-xs font-extrabold text-[#f7ca14]"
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
