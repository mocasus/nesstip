import { makeId } from '../data/unnes';
import { isSupabaseConfigured, supabase } from './supabase';

const VAPID_PUBLIC_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY || '').trim();
const PUSH_PREF_KEY = 'nesstip_push_enabled';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isNotificationSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function isServiceWorkerPushSupported() {
  return (
    isNotificationSupported() &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

export function hasVapidKey() {
  return Boolean(VAPID_PUBLIC_KEY && VAPID_PUBLIC_KEY.length > 20);
}

export function getNotificationPermission() {
  if (!isNotificationSupported()) return 'unsupported';
  return Notification.permission; // 'default' | 'granted' | 'denied'
}

export function isPushPrefEnabled() {
  try {
    return localStorage.getItem(PUSH_PREF_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setPushPrefEnabled(val) {
  try {
    localStorage.setItem(PUSH_PREF_KEY, val ? 'on' : 'off');
  } catch {
    // ignore storage errors
  }
}

export function isIosSafariNotStandalone() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
  return isIos && !standalone;
}

export async function getActivePushSubscription() {
  if (!isServiceWorkerPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.ready;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function enablePushNotifications(userId) {
  if (!isNotificationSupported()) {
    return { ok: false, mode: 'unsupported', message: 'Browser ini belum mendukung notifikasi.' };
  }

  const perm = await Notification.requestPermission();
  if (perm !== 'granted') {
    setPushPrefEnabled(false);
    return {
      ok: false,
      mode: perm,
      message:
        perm === 'denied'
          ? 'Izin notifikasi diblokir browser. Aktifkan dari Setelan Situs di browser.'
          : 'Izin notifikasi belum disetujui.'
    };
  }

  setPushPrefEnabled(true);

  // Full background Web Push when VAPID key & PushManager are available
  if (isServiceWorkerPushSupported() && hasVapidKey() && userId && isSupabaseConfigured && supabase) {
    try {
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
        });
      }
      const json = sub.toJSON();
      const endpoint = json.endpoint || '';
      const p256dh = json.keys?.p256dh || '';
      const auth = json.keys?.auth || '';
      if (endpoint && p256dh && auth) {
        const { error } = await supabase.from('push_subscriptions').upsert(
          {
            id: makeId('psub'),
            user_id: userId,
            endpoint,
            p256dh,
            auth,
            user_agent: (navigator.userAgent || '').slice(0, 200),
            updated_at: new Date().toISOString()
          },
          { onConflict: 'endpoint' }
        );
        if (error) {
          console.warn('Push subscription save warning:', error.message);
          return {
            ok: true,
            mode: 'local',
            message: 'Notifikasi browser aktif! (Jalankan migrate_v15 untuk simpan push background.)'
          };
        }
        return {
          ok: true,
          mode: 'webpush',
          message: 'Notifikasi push HP aktif! Order masuk tetap bunyi walau tab ditutup.'
        };
      }
    } catch (err) {
      console.warn('Web Push subscribe fallback:', err?.message);
    }
  }

  // Graceful immediate browser/SW notifications while app/tab is open
  showLocalNotification('Notifikasi Nesstip aktif', 'Kamu akan mendapat pop-up saat ada order atau update terbaru.', '/');
  return {
    ok: true,
    mode: 'local',
    message: 'Notifikasi browser aktif! Pop-up akan muncul saat ada order atau update pesanan.'
  };
}

export async function disablePushNotifications() {
  setPushPrefEnabled(false);
  if (isServiceWorkerPushSupported()) {
    try {
      const sub = await getActivePushSubscription();
      if (sub) {
        const endpoint = sub.endpoint;
        await sub.unsubscribe().catch(() => {});
        if (endpoint && isSupabaseConfigured && supabase) {
          await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint);
        }
      }
    } catch {
      // ignore cleanup errors
    }
  }
  return { ok: true, message: 'Notifikasi perangkat dimatikan.' };
}

export async function showLocalNotification(title, body, url = '/') {
  if (!isNotificationSupported() || Notification.permission !== 'granted' || !isPushPrefEnabled()) {
    return;
  }
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.showNotification) {
        await reg.showNotification(title, {
          body,
          icon: '/logo-unnes-emblem.png',
          badge: '/logo-unnes-emblem.png',
          vibrate: [120, 60, 120],
          tag: `nesstip-${Date.now()}`,
          data: { url }
        });
        return;
      }
    }
    // Fallback Notification constructor
    const n = new Notification(title, {
      body,
      icon: '/logo-unnes-emblem.png'
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {
    // ignore restricted notification contexts
  }
}
