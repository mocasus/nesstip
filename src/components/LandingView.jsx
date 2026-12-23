import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BadgeCheck,
  LocateFixed,
  Mail,
  MapPin
} from 'lucide-react';
import {
  calcDistanceKm,
  DEFAULT_ZONES,
  estimateFeeFromDistance,
  fmtRp,
  POPULAR_JASTIP_SPOTS,
  UNNES_SPOTS
} from '../data/unnes';
import { isSupabaseConfigured } from '../lib/supabase';
import { fetchLobbySnapshot } from '../lib/nesstipApi';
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
  const [pickup, setPickup] = useState(UNNES_SPOTS[1]); // FMIPA
  const [dropoff, setDropoff] = useState(UNNES_SPOTS[8]); // Banaran
  const [liveTracking, setLiveTracking] = useState(false);
  const [gpsStatus, setGpsStatus] = useState('');
  const [gpsAccuracy, setGpsAccuracy] = useState(null);
  const watchIdRef = useRef(null);

  const [email, setEmail] = useState('');
  const [otpSentTo, setOtpSentTo] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpMsg, setOtpMsg] = useState('');
  const [otpErr, setOtpErr] = useState('');
  const [lobby, setLobby] = useState({ drivers: [], recent_orders: [], announcements: [] });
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
    if (!isSupabaseConfigured) return;
    fetchLobbySnapshot().then(setLobby).catch(() => {});
  }, []);

  const toggleLiveGps = () => {
    if (liveTracking) {
      stopLiveGps();
      setGpsStatus('');
      setGpsAccuracy(null);
      return;
    }
    if (!navigator.geolocation) {
      setGpsStatus('GPS tidak tersedia di browser ini.');
      return;
    }
    setGpsStatus('Mencari lokasi...');
    setLiveTracking(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const acc = Math.round(pos.coords.accuracy || 0);
        setGpsAccuracy(acc);
        setGpsStatus(`Live GPS (±${acc} m)`);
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
        setGpsStatus(
          err.code === 1
            ? 'Izin lokasi ditolak browser. Ketuk peta untuk memilih titik.'
            : 'Lokasi belum terdeteksi. Ketuk peta untuk memilih titik.'
        );
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 }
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
    const el = document.getElementById(isSupabaseConfigured ? 'login-email' : 'setup-notice');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (el.tagName === 'INPUT') setTimeout(() => el.focus(), 320);
    }
  };

  const goLegal = (e, path) => {
    if (onNavigate) {
      e.preventDefault();
      onNavigate(path);
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#022638]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
          <a href="#top" className="flex items-center gap-2.5">
            <img src="/logo-unnes-emblem.png" alt="Logo UNNES" className="h-9 w-9 object-contain" />
            <span className="text-[17px] font-extrabold tracking-tight text-[#022638]">Nesstip</span>
          </a>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex" aria-label="Navigasi utama">
            <a href="#cara-pesan" className="transition-colors hover:text-[#0a3566]">Cara pesan</a>
            <a href="#verifikasi" className="transition-colors hover:text-[#0a3566]">Verifikasi driver</a>
            <a href="#tarif" className="transition-colors hover:text-[#0a3566]">Acuan tarif</a>
          </nav>

          <div className="flex items-center gap-2">
            <InstallPwaButton />
            <button
              type="button"
              onClick={focusLogin}
              className="anim-press h-9 rounded-full bg-[#0a3566] px-4 text-xs font-bold text-white hover:bg-[#022638]"
            >
              {isSupabaseConfigured ? 'Masuk' : 'Info setup'}
            </button>
          </div>
        </div>
      </header>

      {/* Balanced Hero + Live Campus Map */}
      <section id="top" className="mx-auto max-w-6xl px-5 pb-14 pt-8 lg:pb-16 lg:pt-12">
        <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.06fr] lg:gap-12">
          {/* Left: Clean Editorial Headline + Full-Width Auth */}
          <div className="anim-dialog space-y-6">
            <div className="space-y-3">
              <h1 className="max-w-lg text-4xl font-extrabold leading-[1.06] tracking-[-0.03em] text-[#022638] sm:text-[2.85rem]">
                Antar jemput &amp; jastip sekitar UNNES.
              </h1>
              <p className="max-w-[46ch] text-base leading-relaxed text-slate-600">
                Pilih titik di peta kampus atau ketik alamat, cek acuan ongkir otomatis, lalu bayar langsung ke driver lewat QRIS dinamis atau tunai.
              </p>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0a3566]">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#d4a400]" />
                <span>Sekaran, Gunungpati — Komunitas Mahasiswa UNNES</span>
              </p>
            </div>

            {isSupabaseConfigured ? (
              <div className="max-w-lg space-y-3.5">
                {/* Promote Google OAuth (no rate limit!) when enabled */}
                {googleEnabled && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onGoogleLogin}
                      className="anim-press inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-[#0a3566] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#022638] disabled:opacity-60"
                    >
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white">
                        <GoogleIcon />
                      </span>
                      <span>{busy ? 'Membuka Google...' : 'Lanjutkan dengan Google'}</span>
                    </button>
                    <div className="flex items-center gap-3 text-xs leading-none text-slate-500">
                      <span className="h-px flex-1 bg-slate-200" />
                      <span>atau lewat email</span>
                      <span className="h-px flex-1 bg-slate-200" />
                    </div>
                  </>
                )}

                <form onSubmit={otpSentTo ? handleVerifyOtpSubmit : handleSendOtpSubmit} className="space-y-2.5">
                  <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700">
                    {otpSentTo ? `Verifikasi untuk ${otpSentTo}` : 'Masuk pakai tautan email / OTP'}
                  </label>

                  {!otpSentTo ? (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        id="login-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@students.unnes.ac.id"
                        className="h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-sm text-[#022638] outline-none placeholder:text-slate-400 focus:border-[#0a3566] focus:ring-2 focus:ring-[#0a3566]/10 sm:flex-1"
                      />
                      <button
                        type="submit"
                        disabled={otpBusy || cooldownSec > 0}
                        className="anim-press inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#0a3566] bg-white px-5 text-sm font-bold text-[#0a3566] hover:bg-[#e9eff6] disabled:opacity-50"
                      >
                        <Mail className="h-4 w-4" />
                        <span>
                          {otpBusy ? 'Mengirim...' : cooldownSec > 0 ? `Tunggu ${cooldownSec} dtk` : 'Kirim link'}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          id="login-email"
                          inputMode="numeric"
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                          placeholder="Kode OTP 6 digit"
                          className="num h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-sm tracking-[0.18em] outline-none focus:border-[#0a3566] focus:ring-2 focus:ring-[#0a3566]/10 sm:flex-1"
                        />
                        <button
                          type="submit"
                          disabled={otpBusy || otpCode.length < 6}
                          className="anim-press h-12 shrink-0 rounded-xl bg-[#0a3566] px-5 text-sm font-bold text-white hover:bg-[#022638] disabled:opacity-50"
                        >
                          {otpBusy ? 'Memeriksa...' : 'Verifikasi'}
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

                  {otpMsg && <p className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-emerald-900">{otpMsg}</p>}
                  {otpErr && <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-rose-700">{otpErr}</p>}
                </form>

                {!googleEnabled && (
                  <p className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                    <GoogleIcon />
                    <span>Login Google segera aktif. Saat ini gunakan <strong>Kirim link</strong> email di atas.</span>
                  </p>
                )}

                <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-600">
                  <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0a3566]" />
                  <span>
                    Email <strong className="text-[#022638]">@students.unnes.ac.id</strong> /{' '}
                    <strong className="text-[#022638]">@mail.unnes.ac.id</strong> otomatis mendapat badge <strong>Terverifikasi UNNES</strong>. Upload QRIS di Profil untuk mengaktifkan mode driver.
                  </span>
                </p>
              </div>
            ) : (
              <div id="setup-notice" className="max-w-lg space-y-2 border-l-4 border-[#f7ca14] bg-[#fffdf2] px-4 py-3 text-sm text-[#022638]">
                <p className="font-bold">Menunggu koneksi Supabase</p>
                <p className="text-xs leading-relaxed text-slate-600">
                  Isi <code>VITE_SUPABASE_URL</code> dan <code>VITE_SUPABASE_ANON_KEY</code> di Vercel untuk mengaktifkan login, order live, chat, dan QRIS dinamis.
                </p>
              </div>
            )}

            {error && (
              <p className="max-w-lg rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700">
                {error}
              </p>
            )}

            {/* Quiet 3-item summary row balancing left column */}
            <div className="grid max-w-lg grid-cols-3 gap-4 border-t border-slate-200 pt-5 text-xs">
              <div>
                <div className="num text-base font-extrabold text-[#0a3566]">Rp 7.000</div>
                <div className="text-slate-500">Acuan anjem</div>
              </div>
              <div>
                <div className="num text-base font-extrabold text-[#0a3566]">Rp 6.000</div>
                <div className="text-slate-500">Acuan jastip</div>
              </div>
              <div>
                <div className="text-base font-extrabold text-[#022638]">QRIS</div>
                <div className="text-slate-500">Nominal otomatis</div>
              </div>
            </div>
          </div>

          {/* Right: Clean Interactive UNNES Map */}
          <div className="space-y-3">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="relative">
                <UnnesMapPicker
                  pickup={pickup}
                  dropoff={dropoff}
                  activeTarget={activeTarget}
                  onPickPoint={handleMapPick}
                  height={330}
                  hideTopOverlay
                />
                <div className="pointer-events-none absolute left-3 top-3 z-[400] rounded-full bg-[#022638]/90 px-3 py-1 text-[11px] font-bold text-[#f7ca14] shadow-sm backdrop-blur-sm">
                  Ketuk peta: titik {activeTarget === 'pickup' ? 'A (Jemput)' : 'B (Tujuan)'}
                </div>
              </div>

              <div className="border-t border-slate-200/80 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-1 rounded-full bg-slate-100 p-0.5 text-xs font-bold">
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
                    <span>{liveTracking ? (gpsAccuracy !== null ? `Live ±${gpsAccuracy}m` : 'Melacak') : 'GPS live'}</span>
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

                  <div className="shrink-0 text-right">
                    <div className="num text-[11px] font-semibold text-slate-500">{distanceKm} km · acuan</div>
                    <div className="num text-lg font-extrabold leading-tight text-[#0a3566]">{fmtRp(estimatedFee)}</div>
                  </div>
                </div>

                {gpsStatus && !liveTracking && (
                  <p className="mt-2 text-[11px] font-medium text-amber-800">{gpsStatus}</p>
                )}
              </div>
            </div>

            {/* Wrapped Clean Spot Pills (no cut-off edges) */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="pr-1 text-[11px] font-semibold text-slate-500">
                Pilih {activeTarget === 'pickup' ? 'A' : 'B'}:
              </span>
              {UNNES_SPOTS.slice(0, 8).map((spot) => (
                <button
                  key={spot.id}
                  type="button"
                  onClick={() => handleMapPick(activeTarget, spot)}
                  className="anim-press rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-[#0a3566] hover:text-[#0a3566]"
                >
                  {spot.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Public Live Lobby (Announcements + Verified Drivers + Anonymised Route Feed) */}
      {(lobby.announcements.length > 0 || lobby.drivers.length > 0 || lobby.recent_orders.length > 0) && (
        <section id="lobby" className="border-t border-slate-200/80 bg-white py-14">
          <div className="mx-auto max-w-6xl px-5">
            <LobbyFeed
              announcements={lobby.announcements}
              drivers={lobby.drivers}
              recentOrders={lobby.recent_orders}
            />
          </div>
        </section>
      )}

      {/* Open 3-Step Flow */}
      <section id="cara-pesan" className="border-y border-slate-200/80 bg-[#f4f6f9] py-14">
        <div className="mx-auto max-w-6xl px-5">
          <div className="mb-10 max-w-lg space-y-1.5">
            <h2 className="text-3xl font-extrabold tracking-[-0.025em] text-[#022638]">
              Tiga langkah sampai tujuan
            </h2>
            <p className="text-base text-slate-600">
              Ringkas agar pemesanan di sela jam kuliah selesai kurang dari semenit.
            </p>
          </div>

          <div className="grid gap-8 md:grid-cols-3 md:gap-10">
            {[
              {
                num: '1',
                title: 'Tentukan rute di peta',
                desc: 'Pakai GPS live, ketuk peta Sekaran, atau pilih titik cepat kampus. Jastip bisa tambah beberapa tempat beli (+Rp 2.000/tempat).'
              },
              {
                num: '2',
                title: 'Sepakati ongkir & bayar',
                desc: 'Tarif awal hanya acuan. Driver bisa menyesuaikan harga akhir lalu QRIS dinamis mengunci nominal tepat tanpa salah transfer.'
              },
              {
                num: '3',
                title: 'Pantau & chat di satu layar',
                desc: 'Hubungi driver langsung lewat chat pesanan dari diterima sampai selesai, lalu tinggalkan rating.'
              }
            ].map((item) => (
              <div key={item.num} className="space-y-2.5 border-t-2 border-[#0a3566] pt-4">
                <span className="num text-sm font-extrabold text-[#0a3566]">{item.num}</span>
                <h3 className="text-lg font-extrabold text-[#022638]">{item.title}</h3>
                <p className="text-sm leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2-Tier Verification */}
      <section id="verifikasi" className="mx-auto max-w-6xl px-5 py-14">
        <div className="mb-10 max-w-xl space-y-1.5">
          <h2 className="text-3xl font-extrabold tracking-[-0.025em] text-[#022638]">
            Dua tingkat verifikasi driver
          </h2>
          <p className="text-base text-slate-600">
            Cukup pakai email kampus untuk langsung menjadi driver. Badge emas diberikan terpisah oleh admin bagi driver pilihan.
          </p>
        </div>

        <div className="grid gap-8 md:grid-cols-2 md:gap-0 md:divide-x md:divide-slate-200">
          <div className="space-y-3.5 md:pr-12">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e9eff6] px-3 py-1 text-xs font-extrabold text-[#0a3566]">
              <BadgeCheck className="h-4 w-4" />
              Terverifikasi UNNES
            </span>
            <h3 className="text-xl font-extrabold text-[#022638]">Otomatis lewat email kampus</h3>
            <p className="text-sm leading-relaxed text-slate-600">
              Masuk dengan <span className="font-semibold text-[#022638]">@students.unnes.ac.id</span> atau{' '}
              <span className="font-semibold text-[#022638]">@mail.unnes.ac.id</span> langsung mendapatkan badge kampus. Untuk mulai mengambil order sebagai driver, cukup upload QRIS valid di Profil.
            </p>
            <p className="text-xs font-semibold text-[#0a3566]">
              Akun mahasiswa baru tetap aman mulai sebagai pemesan.
            </p>
          </div>

          <div className="space-y-3.5 border-t border-slate-200 pt-8 md:border-t-0 md:pl-12 md:pt-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f7ca14] px-3 py-1 text-xs font-extrabold text-[#022638]">
              <Award className="h-4 w-4" />
              Rekomendasi Admin
            </span>
            <h3 className="text-xl font-extrabold text-[#022638]">Tingkat lanjutan pilihan admin</h3>
            <p className="text-sm leading-relaxed text-slate-600">
              Diberikan langsung oleh admin Nesstip kepada driver yang aktif, responsif, dan terpercaya. Profil berbadge emas diprioritaskan di urutan atas.
            </p>
            <p className="text-xs font-semibold text-[#755800]">
              Opsional — tidak bisa diaktifkan sendiri oleh pengguna.
            </p>
          </div>
        </div>
      </section>

      {/* Tariff Reference Table */}
      <section id="tarif" className="border-t border-slate-200/80 bg-[#f4f6f9] py-14">
        <div className="mx-auto max-w-6xl px-5">
          <div className="mb-8 max-w-xl space-y-1.5">
            <h2 className="text-3xl font-extrabold tracking-[-0.025em] text-[#022638]">
              Acuan tarif sekitar UNNES
            </h2>
            <p className="text-sm leading-relaxed text-slate-600">
              Harga akhir bersifat opsional dan ditentukan bersama driver. Anjem mulai <strong className="text-[#022638]">Rp 7.000</strong>, sedangkan jastip mulai <strong className="text-[#022638]">Rp 6.000</strong> (+<strong className="text-[#022638]">Rp 2.000</strong> per tambahan tempat beli).
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b-2 border-[#022638] text-xs font-bold text-slate-500">
                  <th className="pb-3 pr-4">Area</th>
                  <th className="pb-3 pr-4">Wilayah</th>
                  <th className="pb-3 pr-4 text-right">Acuan anjem</th>
                  <th className="pb-3 text-right">Acuan jastip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {DEFAULT_ZONES.map((z) => (
                  <tr key={z.id}>
                    <td className="py-3 pr-4 font-semibold text-[#022638]">{z.name}</td>
                    <td className="py-3 pr-4 text-slate-500">{z.area_group}</td>
                    <td className="num py-3 pr-4 text-right font-bold text-[#0a3566]">{fmtRp(z.base_fare)}</td>
                    <td className="num py-3 text-right font-bold text-[#022638]">{fmtRp(z.jastip_fee)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-[#022638]">Jastip populer:</span>
            {POPULAR_JASTIP_SPOTS.map((spot) => (
              <span key={spot} className="rounded-full border border-slate-200 bg-white px-3 py-1 text-slate-700">
                {spot}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="bg-[#0a3566] py-14 text-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-5 sm:flex-row sm:items-center">
          <div className="space-y-1.5">
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Mulai pakai Nesstip sekarang
            </h2>
            <p className="text-sm text-blue-100/80">
              Gratis tanpa biaya daftar. Pembayaran langsung ke driver yang mengantar.
            </p>
          </div>
          <button
            type="button"
            onClick={focusLogin}
            className="anim-press inline-flex h-12 shrink-0 items-center gap-2 rounded-xl bg-[#f7ca14] px-6 text-sm font-extrabold text-[#022638] hover:bg-[#f8ce31]"
          >
            <span>{isSupabaseConfigured ? 'Masuk ke Nesstip' : 'Lihat status setup'}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-5 py-7 text-xs text-slate-500 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <img src="/logo-unnes-emblem.png" alt="Logo UNNES" className="h-7 w-7 object-contain" />
            <span>
              <strong className="text-[#022638]">Nesstip</strong> — Komunitas mahasiswa UNNES, Sekaran, Semarang
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-5 font-medium">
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
