import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BadgeCheck,
  Bike,
  LocateFixed,
  Mail,
  MapPin,
  MessageCircle,
  QrCode,
  ShoppingBag,
  Sparkles,
  Wallet
} from 'lucide-react';
import {
  calcDistanceKm,
  DEFAULT_ZONES,
  estimateFeeFromDistance,
  fmtRp,
  POPULAR_JASTIP_SPOTS,
  UNNES_SPOTS
} from '../data/unnes';
import { getGeoErrorInfo } from '../lib/geo';
import { fetchLobbySnapshot, isRecentlyOnline, ONLINE_GRACE_MS } from '../lib/nesstipApi';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { CsSupportButton } from './CsSupportButton';
import { GeoHelpNotice } from './GeoHelpNotice';
import { InstallPwaButton } from './InstallPwaButton';
import { LobbyFeed } from './LobbyFeed';
import { UnnesMapPicker } from './UnnesMapPicker';

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}

export function LandingView({
  onGoogleLogin,
  onSendOtp,
  onVerifyOtp,
  onNavigate,
  googleEnabled = true,
  busy,
  error
}) {
  const [serviceType, setServiceType] = useState('anjem');
  const [activeTarget, setActiveTarget] = useState('dropoff');
  const [pickup, setPickup] = useState(UNNES_SPOTS[1]);
  const [dropoff, setDropoff] = useState(UNNES_SPOTS[8]);
  const [liveTracking, setLiveTracking] = useState(false);
  const [geoInfo, setGeoInfo] = useState(null);
  const [gpsAccuracy, setGpsAccuracy] = useState(null);
  const [totalOnlineCount, setTotalOnlineCount] = useState(1);
  const watchIdRef = useRef(null);

  const [email, setEmail] = useState('');
  const [otpSentTo, setOtpSentTo] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpMsg, setOtpMsg] = useState('');
  const [otpErr, setOtpErr] = useState('');
  const [lobby, setLobby] = useState({ online_15m: 0, drivers: [], recent_orders: [], announcements: [] });
  const [cooldownSec, setCooldownSec] = useState(() => {
    try {
      const until = Number(localStorage.getItem('nesstip_otp_cooldown_until') || 0);
      return Math.max(0, Math.ceil((until - Date.now()) / 1000));
    } catch {
      return 0;
    }
  });

  useEffect(() => {
    if (cooldownSec <= 0) return undefined;
    const t = setTimeout(() => setCooldownSec((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldownSec]);

  const stopLiveGps = () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setLiveTracking(false);
  };

  useEffect(() => () => stopLiveGps(), []);

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    fetchLobbySnapshot().then(setLobby).catch(() => {});

    if (!supabase) return undefined;
    let guestKey = 'guest_' + Math.random().toString(36).slice(2, 10);
    try {
      const saved = sessionStorage.getItem('nesstip_guest_presence_key');
      if (saved) guestKey = saved;
      else sessionStorage.setItem('nesstip_guest_presence_key', guestKey);
    } catch {
      // ignore storage errors
    }

    const recentSeen = {};
    try {
      const saved = JSON.parse(localStorage.getItem('nesstip_recent_seen') || '{}');
      if (saved && typeof saved === 'object') Object.assign(recentSeen, saved);
    } catch {
      // ignore storage errors
    }

    const ch = supabase.channel('nesstip-presence', {
      config: { presence: { key: guestKey } }
    });
    const sync = () => {
      const now = Date.now();
      const state = ch.presenceState() || {};
      for (const k of Object.keys(state)) {
        recentSeen[k] = now;
      }
      recentSeen[guestKey] = now;
      const alive = {};
      for (const [k, ts] of Object.entries(recentSeen)) {
        if (now - Number(ts) <= ONLINE_GRACE_MS) alive[k] = Number(ts);
      }
      try {
        localStorage.setItem('nesstip_recent_seen', JSON.stringify(alive));
      } catch {
        // ignore storage errors
      }
      setTotalOnlineCount(Math.max(1, Object.keys(alive).length));
    };
    ch
      .on('presence', { event: 'sync' }, sync)
      .on('presence', { event: 'join' }, sync)
      .on('presence', { event: 'leave' }, ({ key }) => {
        if (key) recentSeen[key] = Date.now();
        sync();
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await ch.track({
            guest: true,
            online_at: new Date().toISOString()
          });
          sync();
        }
      });

    const expiry = setInterval(sync, 30_000);

    return () => {
      clearInterval(expiry);
      supabase.removeChannel(ch);
    };
  }, []);

  const toggleLiveGps = () => {
    if (liveTracking) {
      stopLiveGps();
      setGeoInfo(null);
      setGpsAccuracy(null);
      return;
    }
    if (!navigator.geolocation || !window.isSecureContext) {
      setGeoInfo(getGeoErrorInfo(null));
      return;
    }
    setGeoInfo(null);
    setLiveTracking(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const acc = Math.round(pos.coords.accuracy || 0);
        setGpsAccuracy(acc);
        setGeoInfo(null);
        setPickup({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: 'Lokasiku saat ini',
          area: 'GPS'
        });
        setActiveTarget('dropoff');
      },
      (err) => {
        stopLiveGps();
        setGpsAccuracy(null);
        setGeoInfo(getGeoErrorInfo(err));
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );
  };

  const distanceKm = useMemo(() => calcDistanceKm(pickup, dropoff), [pickup, dropoff]);
  const estimatedFee = useMemo(
    () => estimateFeeFromDistance(serviceType, distanceKm),
    [serviceType, distanceKm]
  );

  const handleMapPick = (target, point) => {
    if (target === 'pickup') {
      stopLiveGps();
      setPickup(point);
      setActiveTarget('dropoff');
    } else {
      setDropoff(point);
    }
  };

  const handleSendOtpSubmit = async (e) => {
    e.preventDefault();
    if (!onSendOtp || cooldownSec > 0) return;
    setOtpBusy(true);
    setOtpErr('');
    setOtpMsg('');
    try {
      const sentEmail = await onSendOtp(email);
      setOtpSentTo(sentEmail);
      const until = Date.now() + 60_000;
      try {
        localStorage.setItem('nesstip_otp_cooldown_until', String(until));
      } catch {
        // ignore storage errors
      }
      setCooldownSec(60);
      setOtpMsg(`Tautan masuk terkirim ke ${sentEmail}. Klik tautan di inbox, atau isi kode 6 digit bila tersedia.`);
    } catch (err) {
      setOtpErr(err?.message || 'Gagal mengirim email masuk.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtpSubmit = async (e) => {
    e.preventDefault();
    if (!onVerifyOtp) return;
    setOtpBusy(true);
    setOtpErr('');
    try {
      await onVerifyOtp(otpSentTo || email, otpCode);
    } catch (err) {
      setOtpErr(err?.message || 'Kode OTP tidak cocok atau sudah kedaluwarsa.');
    } finally {
      setOtpBusy(false);
    }
  };

  const focusLogin = () => {
    const el = document.getElementById(isSupabaseConfigured ? 'login-card' : 'setup-notice');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const inp = document.getElementById('login-email');
      if (inp) setTimeout(() => inp.focus(), 350);
    }
  };

  const goLegal = (e, path) => {
    if (onNavigate) {
      e.preventDefault();
      onNavigate(path);
    }
  };

  const displayOnlineCount = Math.max(1, totalOnlineCount, Number(lobby.online_15m || 0));
  const onlineDrivers = lobby.drivers.filter(
    (d) => d.is_online !== false && (d.last_seen_at ? isRecentlyOnline(d.last_seen_at) : true)
  ).length;

  return (
    <div className="min-h-screen overflow-x-clip bg-[#f6f8fb] text-[#022638]">
      {/* Bright Clean White Header + Hero (navy & gold used strictly as crisp accents) */}
      <div className="border-b border-slate-200/80 bg-white">
        <header className="sticky top-0 z-30 border-b border-slate-200/75 bg-white/95 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
            <a href="#top" className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white p-1">
                <img src="/logo-unnes-emblem.png" alt="Logo UNNES" className="h-full w-full object-contain" />
              </span>
              <span className="leading-tight">
                <span className="block text-[17px] font-extrabold tracking-tight text-[#022638]">Nesstip</span>
                <span className="hidden text-[10px] font-bold text-[#0a3566] sm:block">UNNES Sekaran</span>
              </span>
            </a>

            <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex" aria-label="Navigasi utama">
              <a href="#lobby" className="transition-colors hover:text-[#0a3566]">Driver aktif</a>
              <a href="/menfess" onClick={(e) => goLegal(e, '/menfess')} className="font-bold text-[#0a3566] transition-colors hover:underline">Menfess</a>
              <a href="/qna" onClick={(e) => goLegal(e, '/qna')} className="transition-colors hover:text-[#0a3566]">QnA &amp; Tutorial</a>
              <a href="#tarif" className="transition-colors hover:text-[#0a3566]">Acuan tarif</a>
            </nav>

            <div className="flex items-center gap-2">
              <InstallPwaButton />
              <button
                type="button"
                onClick={focusLogin}
                className="anim-press h-9 rounded-full bg-[#0a3566] px-4 text-xs font-extrabold text-white hover:bg-[#022638]"
              >
                {isSupabaseConfigured ? 'Masuk' : 'Setup'}
              </button>
            </div>
          </div>
        </header>

        {/* Clean Airy Hero on White Canvas */}
        <section id="top" className="mx-auto max-w-6xl px-4 pb-12 pt-8 sm:px-5 lg:pb-16 lg:pt-12">
          <div className="grid items-stretch gap-8 lg:grid-cols-[minmax(0,0.96fr)_minmax(0,1.04fr)] lg:gap-10">
            {/* Left: Crisp Dark Ink Headline + Clean Auth Box */}
            <div className="anim-dialog flex min-w-0 flex-col justify-center space-y-5">
              <div className="space-y-3">
                <h1 className="max-w-lg text-[2.35rem] font-extrabold leading-[1.06] tracking-[-0.03em] text-[#022638] sm:text-[3.1rem]">
                  Antar jemput &amp; jastip kampus UNNES.
                </h1>
                <p className="max-w-[46ch] text-base leading-relaxed text-slate-600">
                  Cek acuan ongkir dari peta Sekaran, tambah beberapa tempat jastip sekaligus, lalu bayar langsung ke driver lewat QRIS dinamis atau tunai.
                </p>
              </div>

              {/* Compact Single-Line Meta Pills */}
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eef3f8] px-3 py-1 text-[#0a3566]">
                  <Bike className="h-3.5 w-3.5" />
                  Anjem <span className="num">7rb</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fff6cf] px-3 py-1 text-[#755800]">
                  <ShoppingBag className="h-3.5 w-3.5" />
                  Jastip <span className="num">6rb</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-emerald-800">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                  </span>
                  <span className="num">
                    {displayOnlineCount} sedang online
                  </span>
                </span>
                {onlineDrivers > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-slate-700">
                    <span className="num">{onlineDrivers} driver siap</span>
                  </span>
                )}
              </div>

              {/* Clean Bordered Auth Card */}
              {isSupabaseConfigured ? (
                <div
                  id="login-card"
                  className="max-w-lg space-y-3 rounded-2xl border border-slate-200 bg-[#f8fafc] p-4 text-[#022638]"
                >
                  {googleEnabled && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={onGoogleLogin}
                        className="anim-press inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-xl bg-[#0a3566] px-5 text-sm font-extrabold text-white hover:bg-[#022638] disabled:opacity-60"
                      >
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white">
                          <GoogleIcon />
                        </span>
                        <span>{busy ? 'Membuka Google...' : 'Lanjutkan dengan Google'}</span>
                        <ArrowRight className="h-4 w-4 text-[#f7ca14]" />
                      </button>
                      <div className="flex items-center gap-3 text-xs leading-none text-slate-500">
                        <span className="h-px flex-1 bg-slate-200" />
                        <span>atau lewat email</span>
                        <span className="h-px flex-1 bg-slate-200" />
                      </div>
                    </>
                  )}

                  <form onSubmit={otpSentTo ? handleVerifyOtpSubmit : handleSendOtpSubmit} className="space-y-2.5">
                    {!otpSentTo ? (
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          id="login-email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="nama@students.unnes.ac.id"
                          className="h-11 w-full rounded-xl border border-slate-300 bg-white px-4 text-sm text-[#022638] outline-none placeholder:text-slate-500 focus:border-[#0a3566] sm:flex-1"
                        />
                        <button
                          type="submit"
                          disabled={otpBusy || cooldownSec > 0}
                          className="anim-press inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#0a3566]/25 bg-white px-4 text-sm font-bold text-[#0a3566] hover:bg-[#e9eff6] disabled:opacity-50"
                        >
                          <Mail className="h-4 w-4" />
                          <span>
                            {otpBusy ? 'Kirim...' : cooldownSec > 0 ? `${cooldownSec} dtk` : 'Kirim link'}
                          </span>
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            id="login-email"
                            inputMode="numeric"
                            value={otpCode}
                            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                            placeholder="Kode OTP 6 digit"
                            className="num h-11 w-full rounded-xl border border-slate-300 bg-white px-4 text-sm tracking-[0.18em] outline-none focus:border-[#0a3566] sm:flex-1"
                          />
                          <button
                            type="submit"
                            disabled={otpBusy || otpCode.length < 6}
                            className="anim-press h-11 shrink-0 rounded-xl bg-[#0a3566] px-5 text-sm font-bold text-white disabled:opacity-50"
                          >
                            {otpBusy ? 'Cek...' : 'Verifikasi'}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => { setOtpSentTo(''); setOtpCode(''); setOtpMsg(''); setOtpErr(''); }}
                          className="text-xs font-semibold text-[#0a3566] hover:underline"
                        >
                          Ganti email atau kirim ulang
                        </button>
                      </div>
                    )}

                    {otpMsg && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">{otpMsg}</p>}
                    {otpErr && <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{otpErr}</p>}
                  </form>

                  <p className="flex items-start gap-2 pt-0.5 text-[11px] leading-relaxed text-slate-600">
                    <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0a3566]" />
                    <span>
                      Daftar &amp; jadi driver <strong className="text-[#022638]">tidak wajib pakai akun UNNES</strong> — email biasa (Gmail) juga boleh. Pakai <strong className="text-[#022638]">@students.unnes.ac.id</strong> hanya biar lebih cepat karena otomatis terverifikasi. Data kamu aman dan tidak disalahgunakan.{' '}
                      <span className="font-semibold text-slate-500">Wajib isi No. WA sebelum memesan &amp; upload QRIS untuk aktif sebagai driver.</span>
                    </span>
                  </p>
                </div>
              ) : (
                <div id="setup-notice" className="max-w-lg space-y-2 rounded-2xl border border-amber-300 bg-[#fff9db] px-5 py-4 text-sm text-[#022638]">
                  <p className="font-extrabold">Menunggu koneksi Supabase</p>
                  <p className="text-xs leading-relaxed">
                    Isi <code>VITE_SUPABASE_URL</code> dan <code>VITE_SUPABASE_ANON_KEY</code> di Vercel untuk mengaktifkan login, order live, chat, dan QRIS dinamis.
                  </p>
                </div>
              )}

              {error && (
                <p className="max-w-lg rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700">
                  {error}
                </p>
              )}
            </div>

            {/* Right: Crisp Live Map Card */}
            <div className="flex min-w-0 flex-col justify-center space-y-3">
              <div className="w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
                <div className="relative isolate z-0">
                  <UnnesMapPicker
                    pickup={pickup}
                    dropoff={dropoff}
                    activeTarget={activeTarget}
                    onPickPoint={handleMapPick}
                    height={330}
                    hideTopOverlay
                  />
                  <div className="pointer-events-none absolute left-3 top-3 z-[400] rounded-full bg-[#022638]/90 px-3 py-1 text-[11px] font-bold text-[#f7ca14] shadow-sm">
                    Ketuk / geser pin {activeTarget === 'pickup' ? 'A' : 'B'}
                  </div>
                </div>

                <div className="border-t border-slate-200/80 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-1 rounded-full bg-slate-100 p-0.5 text-xs font-extrabold">
                      <button
                        type="button"
                        onClick={() => setServiceType('anjem')}
                        className={`anim-press rounded-full px-3.5 py-1 ${
                          serviceType === 'anjem' ? 'bg-[#0a3566] text-white' : 'text-slate-600'
                        }`}
                      >
                        Anjem
                      </button>
                      <button
                        type="button"
                        onClick={() => setServiceType('jastip')}
                        className={`anim-press rounded-full px-3.5 py-1 ${
                          serviceType === 'jastip' ? 'bg-[#f7ca14] text-[#022638]' : 'text-slate-600'
                        }`}
                      >
                        Jastip
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={toggleLiveGps}
                      className={`anim-press inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                        liveTracking
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#e9eff6] text-[#0a3566] hover:bg-[#dce6f2]'
                      }`}
                    >
                      <span className="relative flex h-2 w-2">
                        {liveTracking && (
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-80" />
                        )}
                        <span className={`relative inline-flex h-2 w-2 rounded-full ${liveTracking ? 'bg-white' : 'bg-[#0a3566]'}`} />
                      </span>
                      <LocateFixed className="h-3.5 w-3.5" />
                      <span>{liveTracking ? (gpsAccuracy !== null ? `±${gpsAccuracy}m` : 'Live') : 'GPS live'}</span>
                    </button>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setActiveTarget('pickup')}
                        className={`min-w-0 flex-1 rounded-xl px-2.5 py-1.5 text-left ${
                          activeTarget === 'pickup' ? 'bg-[#e9eff6]' : 'hover:bg-slate-50'
                        }`}
                      >
                        <span className="block text-[10px] font-bold text-slate-500">
                          {serviceType === 'anjem' ? 'Jemput (A)' : 'Beli di (A)'}
                        </span>
                        <span className="block truncate font-bold text-[#022638]">{pickup.label}</span>
                      </button>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <button
                        type="button"
                        onClick={() => setActiveTarget('dropoff')}
                        className={`min-w-0 flex-1 rounded-xl px-2.5 py-1.5 text-left ${
                          activeTarget === 'dropoff' ? 'bg-[#fff6cf]' : 'hover:bg-slate-50'
                        }`}
                      >
                        <span className="block text-[10px] font-bold text-slate-500">Tujuan (B)</span>
                        <span className="block truncate font-bold text-[#022638]">{dropoff.label}</span>
                      </button>
                    </div>

                    <div className="shrink-0 rounded-xl bg-[#f7ca14] px-3 py-1.5 text-right text-[#022638]">
                      <div className="num text-[10px] font-bold opacity-80">{distanceKm} km · acuan</div>
                      <div className="num text-base font-extrabold leading-tight">{fmtRp(estimatedFee)}</div>
                    </div>
                  </div>

                  {geoInfo && (
                    <div className="mt-2.5">
                      <GeoHelpNotice
                        info={geoInfo}
                        onRetry={toggleLiveGps}
                        onDismiss={() => setGeoInfo(null)}
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="pr-1 text-[11px] font-semibold text-slate-500">
                  Pilih {activeTarget === 'pickup' ? 'A' : 'B'}:
                </span>
                {UNNES_SPOTS.slice(0, 7).map((spot) => (
                  <button
                    key={spot.id}
                    type="button"
                    onClick={() => handleMapPick(activeTarget, spot)}
                    className="anim-press rounded-full border border-slate-200 bg-[#f8fafc] px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#0a3566] hover:text-[#0a3566]"
                  >
                    {spot.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Live Lobby (Announcements + Verified Drivers + Anonymised Route Feed) */}
      {(lobby.announcements.length > 0 || lobby.drivers.length > 0 || lobby.recent_orders.length > 0) && (
        <section id="lobby" className="bg-white py-14">
          <div className="mx-auto max-w-6xl px-5">
            <LobbyFeed
              announcements={lobby.announcements}
              drivers={lobby.drivers}
              recentOrders={lobby.recent_orders}
            />
          </div>
        </section>
      )}

      {/* 3-Step Visual Journey */}
      <section id="cara-pesan" className="bg-[#f4f6f9] py-16">
        <div className="mx-auto max-w-6xl px-5">
          <div className="mb-10 max-w-lg space-y-2">
            <h2 className="text-3xl font-extrabold tracking-[-0.025em] text-[#022638]">
              Tiga langkah sampai tujuan
            </h2>
            <p className="text-base text-slate-600">
              Bisa ketik alamat langsung atau pakai peta, selesai kurang dari semenit.
            </p>
          </div>

          <div className="grid items-stretch gap-5 md:grid-cols-3">
            {[
              {
                num: '1',
                icon: MapPin,
                title: 'Tentukan rute atau tempat beli',
                desc: 'Ketik alamat dengan saran otomatis sekitar UNNES, paste link Google Maps, atau geser pin di peta. Jastip bisa tambah tempat (+Rp 2.000/tempat).'
              },
              {
                num: '2',
                icon: Wallet,
                title: 'Total jelas & QRIS Dinamis',
                desc: 'Tarif awal hanya acuan. Untuk jastip, total belanja & ongkir diisi jastiper lalu QRIS dinamis langsung mengunci nominal tepat.'
              },
              {
                num: '3',
                icon: MessageCircle,
                title: 'Chat, live GPS & bukti layar penuh',
                desc: 'Bagikan lokasi live ke driver, hubungi lewat chat atau WhatsApp, dan tunjukkan kartu bukti pembayaran langsung di depan driver.'
              }
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.num} className="flex h-full min-w-0 flex-col gap-4 rounded-2xl border border-slate-200/70 bg-white p-6">
                  <div className="flex items-center justify-between">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0a3566] text-[#f7ca14]">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="num text-3xl font-extrabold text-[#0a3566]/15">{item.num}</span>
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-lg font-extrabold text-[#022638]">{item.title}</h3>
                    <p className="text-sm leading-relaxed text-slate-600">{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bold Contrast 2-Tier Verification Showcase */}
      <section id="verifikasi" className="bg-white py-16">
        <div className="mx-auto max-w-6xl px-5">
          <div className="mb-10 max-w-xl space-y-2">
            <h2 className="text-3xl font-extrabold tracking-[-0.025em] text-[#022638]">
              Dua tingkat verifikasi driver
            </h2>
            <p className="text-base text-slate-600">
              Tidak wajib pakai email kampus — email biasa tetap bisa jadi driver. Data akun dan dokumenmu aman, hanya dipakai untuk operasional &amp; keamanan order.
            </p>
          </div>

          <div className="grid items-stretch gap-5 md:grid-cols-2">
            <div className="flex h-full min-w-0 flex-col justify-between gap-4 rounded-2xl border border-[#0a3566]/15 bg-[#f4f7fb] p-6">
              <div className="space-y-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0a3566] px-3 py-1 text-xs font-extrabold text-white">
                  <BadgeCheck className="h-4 w-4 text-[#f7ca14]" />
                  Terverifikasi UNNES
                </span>
                <h3 className="text-xl font-extrabold text-[#022638]">Lebih cepat dengan email kampus</h3>
                <p className="text-sm leading-relaxed text-slate-600">
                  Akun <strong className="text-[#022638]">@students.unnes.ac.id</strong> atau{' '}
                  <strong className="text-[#022638]">@mail.unnes.ac.id</strong> otomatis terverifikasi tanpa menunggu lama. Bukan syarat wajib — semua email tetap bisa daftar &amp; jadi driver dengan mengisi No. WA aktif dan upload QRIS valid di Profil.
                </p>
              </div>
              <div className="flex items-center gap-2 border-t border-[#0a3566]/10 pt-3.5 text-xs font-bold text-[#0a3566]">
                <QrCode className="h-4 w-4" /> Opsional email kampus · wajib No. WA &amp; QRIS
              </div>
            </div>

            <div className="flex h-full min-w-0 flex-col justify-between gap-4 rounded-2xl border border-[#f7ca14] bg-[#fffdf2] p-6">
              <div className="space-y-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f7ca14] px-3 py-1 text-xs font-extrabold text-[#022638]">
                  <Award className="h-4 w-4" />
                  Rekomendasi Admin
                </span>
                <h3 className="text-xl font-extrabold text-[#022638]">Tingkat lanjutan pilihan admin</h3>
                <p className="text-sm leading-relaxed text-slate-600">
                  Driver dapat mengajukan review dengan melengkapi No. WA, kendaraan, dan foto KTM privat. Driver berbadge emas otomatis diprioritaskan paling atas di lobby &amp; beranda.
                </p>
              </div>
              <div className="flex items-center gap-2 border-t border-[#f7ca14]/50 pt-3.5 text-xs font-bold text-[#755800]">
                <Sparkles className="h-4 w-4" /> Review manual oleh admin via bucket privat
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Modern Tariff Board */}
      <section id="tarif" className="bg-[#f4f6f9] py-16">
        <div className="mx-auto max-w-6xl px-5">
          <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="space-y-2">
              <h2 className="text-3xl font-extrabold tracking-[-0.025em] text-[#022638]">
                Acuan tarif sekitar UNNES
              </h2>
              <p className="max-w-xl text-sm leading-relaxed text-slate-600">
                Harga akhir bersifat fleksibel dan disepakati bersama driver. Anjem mulai <strong className="text-[#022638]">Rp 7.000</strong>, jastip mulai <strong className="text-[#022638]">Rp 6.000</strong> (+<strong className="text-[#022638]">Rp 2.000</strong> per tambahan tempat beli).
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#f8fafc] text-xs font-bold text-slate-600">
                    <th className="px-5 py-3.5">Area</th>
                    <th className="px-5 py-3.5">Wilayah</th>
                    <th className="px-5 py-3.5 text-right">Acuan anjem</th>
                    <th className="px-5 py-3.5 text-right">Acuan jastip</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {DEFAULT_ZONES.map((z) => (
                    <tr key={z.id} className="hover:bg-[#f8fafc]">
                      <td className="px-5 py-3.5 font-semibold text-[#022638]">{z.name}</td>
                      <td className="px-5 py-3.5">
                        <span className="rounded-full bg-[#e9eff6] px-2.5 py-0.5 text-[11px] font-bold text-[#0a3566]">
                          {z.area_group}
                        </span>
                      </td>
                      <td className="num px-5 py-3.5 text-right font-extrabold text-[#0a3566]">{fmtRp(z.base_fare)}</td>
                      <td className="num px-5 py-3.5 text-right font-extrabold text-[#022638]">{fmtRp(z.jastip_fee)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span className="font-bold text-[#022638]">Jastip populer:</span>
            {POPULAR_JASTIP_SPOTS.map((spot) => (
              <span key={spot} className="rounded-full bg-white px-3 py-1 font-semibold text-[#0a3566]">
                {spot}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Clean Framed CTA Band */}
      <section className="bg-white py-12">
        <div className="mx-auto max-w-6xl px-5">
          <div className="flex flex-col items-start justify-between gap-5 rounded-2xl bg-[#0a3566] px-7 py-8 text-white sm:flex-row sm:items-center sm:px-9">
            <div className="space-y-1">
              <h2 className="text-2xl font-extrabold tracking-tight">
                Mulai pakai Nesstip sekarang
              </h2>
              <p className="text-sm text-blue-100/85">
                Gratis tanpa biaya daftar. Pembayaran langsung ke driver yang mengantar.
              </p>
            </div>
            <button
              type="button"
              onClick={focusLogin}
              className="anim-press inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-[#f7ca14] px-5 text-sm font-extrabold text-[#022638] hover:bg-[#f8ce31]"
            >
              <span>{isSupabaseConfigured ? 'Masuk ke Nesstip' : 'Lihat status setup'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Clean White Footer */}
      <footer className="border-t border-slate-200 bg-white text-slate-500">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-5 py-7 text-xs sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <img src="/logo-unnes-emblem.png" alt="Logo UNNES" className="h-7 w-7 object-contain" />
            <span>
              <strong className="text-[#022638]">Nesstip</strong> — Komunitas mahasiswa UNNES, Sekaran, Semarang
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-5 font-medium">
            <a href="/anjem-unnes" onClick={(e) => goLegal(e, '/anjem-unnes')} className="hover:text-[#0a3566]">
              Anjem UNNES
            </a>
            <a href="/jastip-unnes" onClick={(e) => goLegal(e, '/jastip-unnes')} className="hover:text-[#0a3566]">
              Jastip &amp; Open PO
            </a>
            <a href="/qna" onClick={(e) => goLegal(e, '/qna')} className="font-bold text-[#0a3566] hover:underline">
              QnA &amp; Tutorial
            </a>
            <a href="/menfess" onClick={(e) => goLegal(e, '/menfess')} className="font-bold text-[#0a3566] hover:underline">
              Menfess Anonim
            </a>
            <CsSupportButton variant="link" label="Bantuan CS WA" />
            <a href="/privacy" onClick={(e) => goLegal(e, '/privacy')} className="hover:text-[#0a3566]">
              Kebijakan Privasi
            </a>
            <a href="/terms" onClick={(e) => goLegal(e, '/terms')} className="hover:text-[#0a3566]">
              Ketentuan Layanan
            </a>
            <a href="https://github.com/mocasus/nesstip" target="_blank" rel="noreferrer" className="hover:text-[#0a3566]">
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
