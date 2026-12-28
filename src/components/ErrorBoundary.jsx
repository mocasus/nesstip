import { Component } from 'react';
import { captureUiError } from '../lib/sentry';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kesalahan saat memuat halaman.'
    };
  }

  componentDidCatch(error, info) {
    console.error('Nesstip ErrorBoundary caught:', error, info);
    captureUiError(error, { componentStack: info?.componentStack?.slice(0, 400) || '' });
  }

  handleHardReload = async () => {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {
      // ignore cleanup errors
    }
    window.location.reload();
  };

  handleResetLocal = async () => {
    try {
      localStorage.removeItem('nesstip_recent_seen');
      localStorage.removeItem('nesstip_driver_guide');
      localStorage.removeItem('nesstip_liked_fess');
      sessionStorage.clear();
    } catch {
      // ignore storage errors
    }
    await this.handleHardReload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f5f7fa] p-5 text-[#022638]">
        <div className="w-full max-w-md space-y-4 rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <img
            src="/logo-unnes-emblem.png"
            alt="Nesstip"
            className="mx-auto h-12 w-12 object-contain"
          />
          <div className="space-y-1">
            <h1 className="text-lg font-extrabold">Halaman perlu dimuat ulang</h1>
            <p className="text-xs leading-relaxed text-slate-600">
              Kemungkinan ada versi cache lama di browser setelah pembaruan aplikasi.
            </p>
          </div>
          {this.state.message && (
            <p className="break-words rounded-xl bg-slate-100 px-3 py-2 font-mono text-[11px] text-slate-700">
              {this.state.message}
            </p>
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={this.handleHardReload}
              className="h-10 flex-1 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14]"
            >
              Muat ulang bersih
            </button>
            <button
              type="button"
              onClick={this.handleResetLocal}
              className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700"
            >
              Reset cache lokal
            </button>
          </div>
        </div>
      </div>
    );
  }
}
