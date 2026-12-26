import { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing } from 'lucide-react';
import {
  disablePushNotifications,
  enablePushNotifications,
  getActivePushSubscription,
  getNotificationPermission,
  hasVapidKey,
  isIosSafariNotStandalone,
  isNotificationSupported,
  isPushPrefEnabled
} from '../lib/push';

export function PushToggleButton({ userId, compact = false, className = '', onToast }) {
  const [perm, setPerm] = useState(() => getNotificationPermission());
  const [prefOn, setPrefOn] = useState(() => isPushPrefEnabled());
  const [hasSub, setHasSub] = useState(false);
  const [busy, setBusy] = useState(false);

  const supported = isNotificationSupported();
  const isActive = supported && perm === 'granted' && prefOn;

  useEffect(() => {
    let mounted = true;
    getActivePushSubscription().then((sub) => {
      if (mounted) setHasSub(Boolean(sub));
    });
    return () => {
      mounted = false;
    };
  }, [perm, prefOn]);

  const handleToggle = async () => {
    setBusy(true);
    try {
      if (isActive) {
        const res = await disablePushNotifications();
        setPrefOn(false);
        setHasSub(false);
        onToast?.(res.message, 'info');
      } else {
        const res = await enablePushNotifications(userId);
        setPerm(getNotificationPermission());
        setPrefOn(res.ok);
        if (res.mode === 'webpush') setHasSub(true);
        onToast?.(res.message, res.ok ? 'success' : 'warning');
      }
    } finally {
      setBusy(false);
    }
  };

  if (compact) {
    return (
      <button
        type="button"
        disabled={busy || !supported}
        onClick={handleToggle}
        title={
          !supported
            ? 'Browser tidak mendukung notifikasi'
            : perm === 'denied'
              ? 'Notifikasi diblokir di setelan browser'
              : isActive
                ? 'Matikan notifikasi HP'
                : 'Aktifkan notifikasi HP (PWA)'
        }
        className={`anim-press inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-bold disabled:opacity-55 ${
          isActive
            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
            : perm === 'denied'
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-[#0a3566]/20 bg-white text-[#0a3566] hover:bg-[#e9eff6]'
        } ${className}`}
      >
        {isActive ? (
          <BellRing className="h-3.5 w-3.5 text-emerald-600" />
        ) : perm === 'denied' ? (
          <BellOff className="h-3.5 w-3.5" />
        ) : (
          <Bell className="h-3.5 w-3.5 text-[#0a3566]" />
        )}
        <span>
          {busy
            ? '...'
            : isActive
              ? 'Push ON'
              : perm === 'denied'
                ? 'Diblokir'
                : 'Notif HP'}
        </span>
      </button>
    );
  }

  return (
    <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-[#e9eff6] text-[#0a3566]'
            }`}
          >
            {isActive ? <BellRing className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-[#022638]">Notifikasi Push HP (PWA)</h3>
            <p className="text-xs text-slate-500">
              {!supported
                ? 'Browser ini belum mendukung notifikasi push.'
                : isActive
                  ? hasSub && hasVapidKey()
                    ? 'Aktif penuh — order & update tetap masuk walau tab ditutup.'
                    : 'Notifikasi browser aktif saat aplikasi dibuka.'
                  : perm === 'denied'
                    ? 'Izin diblokir browser. Buka Setelan Situs lalu izinkan Notifikasi.'
                    : 'Gratis tanpa batas WA — bunyi saat order baru atau ada update.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={busy || !supported}
          onClick={handleToggle}
          className={`anim-press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold disabled:opacity-55 ${
            isActive
              ? 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              : 'bg-[#0a3566] text-[#f7ca14] hover:bg-[#022638]'
          }`}
        >
          {busy ? 'Memproses...' : isActive ? 'Matikan' : 'Aktifkan notif'}
        </button>
      </div>
      {isIosSafariNotStandalone() && (
        <p className="rounded-xl border border-amber-200 bg-[#fffdf2] px-3 py-2 text-[11px] font-medium text-[#755800]">
          Pengguna iPhone/iPad: tekan <strong>Bagikan → Tambahkan ke Layar Utama</strong> dulu agar notifikasi push PWA bisa aktif.
        </p>
      )}
    </div>
  );
}
