import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BadgeCheck,
  Bike,
  CheckCircle2,
  LocateFixed,
  Mail,
  MapPin,
  MessageCircle,
  QrCode,
  ShieldCheck,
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
import { isSupabaseConfigured } from '../lib/supabase';
import { UnnesMapPicker } from './UnnesMapPicker';

function GoogleIcon() {
  return (
    <svg className="h-5 w-5 shrink-0 rounded-full bg-white p-0.5" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}

export function LandingView({ onGoogleLogin, onSendOtp, onVerifyOtp, onNavigate, busy, error }) {
  // Interactive Realtime Map State
  const [serviceType, setServiceType] = useState('anjem');
  const [activeTarget, setActiveTarget] = useState('dropoff');
  const [pickup, setPickup] = useState(UNNES_SPOTS[1]); // FMIPA default
  const [dropoff, setDropoff] = useState(UNNES_SPOTS[8]); // Banaran default
  const [liveTracking, setLiveTracking] = useState(false);
  const [gpsStatus, setGpsStatus] = useState('');
  const [gpsAccuracy, setGpsAccuracy] = useState(null);
  const watchIdRef = useRef(null);

  // Email Magic Link / OTP State
  const [email, setEmail] = useState('');
  const [otpSentTo, setOtpSentTo] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpMsg, setOtpMsg] = useState('');
  const [otpErr, setOtpErr] = useState('');

  const stopLiveGps = () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setLiveTracking(false);
  };

  useEffect(() => () => stopLiveGps(), []);

  const toggleLiveGps = () => {
    if (liveTracking) {
      stopLiveGps();
      setGpsStatus('Pelacakan GPS dihentikan.');
      setGpsAccuracy(null);
      return;
    }
    if (!navigator.geolocation) {
      setGpsStatus('GPS tidak didukung di browser ini.');
      return;
    }
    setGpsStatus('Mencari sinyal GPS realtime...');
    setLiveTracking(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const acc = Math.round(pos.coords.accuracy || 0);
        setGpsAccuracy(acc);
        setGpsStatus(`GPS realtime aktif (±${acc} m)`);
        setPickup({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: 'Lokasiku (Realtime GPS)',
          area: 'GPS'
        });
        setActiveTarget('dropoff');
      },
      (err) => {
        stopLiveGps();
        setGpsAccuracy(null);
        setGpsStatus(
          err.code === 1
            ? 'Izin lokasi ditolak. Aktifkan izin lokasi browser atau ketuk peta.'
            : 'Sinyal GPS belum tersedia. Ketuk peta untuk memilih titik.'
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
    if (!onSendOtp) return;
    setOtpBusy(true);
    setOtpErr('');
    setOtpMsg('');
    try {
      const sentEmail = await onSendOtp(email);
      setOtpSentTo(sentEmail);
      setOtpMsg(`Link masuk & kode OTP dikirim ke ${sentEmail}. Cek kotak masuk/spam.`);
    } catch (err) {
      setOtpErr(err?.message || 'Gagal mengirim email OTP.');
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
      setOtpErr(err?.message || 'Kode OTP salah atau sudah kedaluwarsa.');
    } finally {
      setOtpBusy(false);
    }
  };

  const scrollToLogin = () => {
    document.getElementById(isSupabaseConfigured ? 'login-box' : 'setup-notice')?.scrollIntoView({ behavior: 'smooth' });
  };

  const goLegal = (e, path) => {
    if (onNavigate) {
      e.preventDefault();
      onNavigate(path);
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f7fa] text-[#022638]">
      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#0a3566]/10 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          <a href="#top" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#0a3566]/10 bg-white p-1 shadow-sm">
              <img src="/logo-unnes-emblem.png" alt="Logo UNNES" className="h-full w-full object-contain" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-base font-extrabold tracking-tight text-[#022638]">Nesstip</span>
                <span className="rounded-md bg-[#f7ca14] px-1.5 py-0.5 text-[10px] font-extrabold text-[#022638]">
                  UNNES
                </span>
              </div>
              <p className="hidden text-[11px] font-medium text-slate-500 sm:block">
                Universitas Negeri Semarang
              </p>
            </div>
          </a>

          <nav className="hidden items-center gap-5 text-xs font-bold text-[#333333] md:flex" aria-label="Navigasi landing">
            <a href="#verifikasi" className="hover:text-[#0a3566]">Verifikasi Driver</a>
            <a href="#cara-pesan" className="hover:text-[#0a3566]">Cara Pesan</a>
            <a href="#tarif" className="hover:text-[#0a3566]">Acuan Tarif</a>
            <a href="#area" className="hover:text-[#0a3566]">Area &amp; Jastip</a>
          </nav>

          <button
            type="button"
            onClick={scrollToLogin}
            className="anim-press inline-flex h-10 items-center gap-2 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-white shadow-sm hover:bg-[#022638]"
          >
            <span>{isSupabaseConfigured ? 'Masuk / Daftar' : 'Status Setup'}</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#f7ca14]" />
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="relative overflow-hidden border-b border-[#0a3566]/10 bg-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-28 -top-24 h-80 w-80 rounded-full bg-[#f7ca14]/20 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -left-24 bottom-0 h-72 w-72 rounded-full bg-[#0a3566]/10 blur-3xl" />

        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-10 lg:grid-cols-[1.02fr_0.98fr] lg:py-14">
          <div className="anim-dialog space-y-5">
            <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[#0a3566]/15 bg-[#f5f7fa] px-3 py-1.5 text-xs font-bold text-[#0a3566]">
              <MapPin className="h-3.5 w-3.5 text-[#d4a400]" />
              <span>Sekaran · Banaran · Patemon · Kampus UNNES</span>
            </div>

            <h1 className="text-4xl font-extrabold leading-[1.06] tracking-tight text-[#022638] sm:text-5xl">
              Antar jemput &amp; jastip mahasiswa UNNES dalam satu layar.
            </h1>

            <p className="max-w-lg text-base leading-relaxed text-[#333333]">
              Lacak titik jemput realtime di peta kampus, lihat acuan ongkir otomatis, bayar lewat{' '}
              <strong className="text-[#0a3566]">QRIS Dinamis</strong> sesuai nominal akhir, dan ngobrol langsung dengan driver terverifikasi.
            </p>

            {/* Auth Card: Email Magic Link / OTP (instant!) + Google OAuth */}
            {isSupabaseConfigured ? (
              <div id="login-box" className="space-y-3 rounded-3xl border border-[#0a3566]/15 bg-[#f5f7fa] p-4">
                <form onSubmit={otpSentTo ? handleVerifyOtpSubmit : handleSendOtpSubmit} className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#022638]">
                    <Mail className="h-4 w-4 text-[#0a3566]" />
                    <span>Masuk instan pakai Email (OTP / Magic Link)</span>
                  </div>

                  {!otpSentTo ? (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@students.unnes.ac.id atau gmail"
                        className="h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-sm outline-none focus:border-[#0a3566]"
                      />
                      <button
                        type="submit"
                        disabled={otpBusy}
                        className="anim-press h-11 shrink-0 rounded-xl bg-[#0a3566] px-5 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638] disabled:opacity-60"
                      >
                        {otpBusy ? 'Mengirim...' : 'Kirim link / OTP'}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          inputMode="numeric"
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                          placeholder="Kode OTP 6 digit dari email"
                          className="num h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-sm tracking-widest outline-none focus:border-[#0a3566]"
                        />
                        <button
                          type="submit"
                          disabled={otpBusy}
                          className="anim-press h-11 shrink-0 rounded-xl bg-[#0a3566] px-5 text-xs font-extrabold text-[#f7ca14] disabled:opacity-60"
                        >
                          {otpBusy ? 'Cek kode...' : 'Verifikasi OTP'}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => { setOtpSentTo(''); setOtpCode(''); setOtpMsg(''); setOtpErr(''); }}
                        className="text-[11px] font-bold text-[#0a3566] underline"
                      >
                        Ganti email atau kirim ulang
                      </button>
                    </div>
                  )}

                  {otpMsg && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">{otpMsg}</p>}
                  {otpErr && <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{otpErr}</p>}
                </form>

                <div className="flex items-center gap-2 text-[11px] font-bold text-slate-400">
                  <span className="h-px flex-1 bg-slate-200" />
                  <span>atau</span>
                  <span className="h-px flex-1 bg-slate-200" />
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={onGoogleLogin}
                  className="anim-press inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 text-xs font-extrabold text-[#022638] hover:border-[#0a3566]/40 disabled:opacity-60"
                >
                  <GoogleIcon />
                  <span>{busy ? 'Membuka Google...' : 'Lanjutkan dengan Google'}</span>
                </button>

                <p className="flex items-start gap-2 text-[11px] font-semibold text-[#333333]">
                  <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0a3566]" />
                  <span>
                    Email <strong className="text-[#0a3566]">@students.unnes.ac.id</strong> /{' '}
                    <strong className="text-[#0a3566]">@mail.unnes.ac.id</strong> langsung aktif sebagai driver{' '}
                    <strong>Terverifikasi UNNES</strong>.
                  </span>
                </p>
              </div>
            ) : (
              <div
                id="setup-notice"
                className="space-y-2 rounded-2xl border border-amber-300 bg-[#fff9db] p-4 text-sm text-[#022638]"
              >
                <div className="flex items-center gap-2 font-extrabold">
                  <ShieldCheck className="h-4 w-4 text-[#9a7200]" />
                  <span>Menunggu konfigurasi Supabase</span>
                </div>
                <p className="text-xs leading-relaxed text-[#333333]">
                  Tambahkan <code>VITE_SUPABASE_URL</code> dan <code>VITE_SUPABASE_ANON_KEY</code> di Vercel Environment Variables lalu jalankan <code>supabase/schema.sql</code> untuk mengaktifkan Login Email OTP/Magic Link, Google OAuth, order live, chat, dan QRIS dinamis.
                </p>
                <p className="text-xs font-semibold text-[#755800]">
                  Peta GPS realtime &amp; kalkulator tarif di samping tetap bisa langsung dicoba.
                </p>
              </div>
            )}

            {error && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">
                {error}
              </p>
            )}

            {/* 3 Highlight Cards */}
            <div className="grid grid-cols-3 gap-3 pt-1">
              <div className="rounded-2xl border border-[#0a3566]/10 bg-[#f5f7fa] p-3.5">
                <Bike className="mb-2 h-5 w-5 text-[#0a3566]" />
                <div className="text-sm font-extrabold text-[#022638]">Anjem</div>
                <div className="text-xs text-slate-600">Mulai Rp 4.000</div>
              </div>
              <div className="rounded-2xl border border-[#0a3566]/10 bg-[#f5f7fa] p-3.5">
                <ShoppingBag className="mb-2 h-5 w-5 text-[#b78900]" />
                <div className="text-sm font-extrabold text-[#022638]">Jastip</div>
                <div className="text-xs text-slate-600">Mulai Rp 6.000</div>
              </div>
              <div className="rounded-2xl border border-[#0a3566]/10 bg-[#f5f7fa] p-3.5">
                <QrCode className="mb-2 h-5 w-5 text-[#0a3566]" />
                <div className="text-sm font-extrabold text-[#022638]">QRIS Dinamis</div>
                <div className="text-xs text-slate-600">Nominal terkunci</div>
              </div>
            </div>
          </div>

          {/* Realtime GPS Interactive Map */}
          <div className="anim-dialog space-y-3 rounded-3xl border border-[#0a3566]/15 bg-white p-4 shadow-xl shadow-[#022638]/10">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div>
                <h2 className="text-sm font-extrabold text-[#022638]">Peta lokasi realtime UNNES</h2>
                <p className="text-[11px] text-slate-500">Aktifkan GPS realtime atau ketuk peta untuk titik A/B</p>
              </div>
              <span className="num rounded-full bg-[#f7ca14] px-3 py-1 text-xs font-extrabold text-[#022638]">
                {distanceKm} km · {fmtRp(estimatedFee)}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl bg-[#eef2f6] p-1">
                <button
                  type="button"
                  onClick={() => setServiceType('anjem')}
                  className={`anim-press rounded-lg px-3 py-1 text-[11px] font-extrabold ${
                    serviceType === 'anjem' ? 'bg-[#0a3566] text-white' : 'text-[#0a3566]'
                  }`}
                >
                  Anjem
                </button>
                <button
                  type="button"
                  onClick={() => setServiceType('jastip')}
                  className={`anim-press rounded-lg px-3 py-1 text-[11px] font-extrabold ${
                    serviceType === 'jastip' ? 'bg-[#f7ca14] text-[#022638]' : 'text-[#0a3566]'
                  }`}
                >
                  Jastip
                </button>
              </div>

              <button
                type="button"
                onClick={toggleLiveGps}
                className={`anim-press inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[11px] font-extrabold ${
                  liveTracking
                    ? 'bg-emerald-600 text-white'
                    : 'border border-[#0a3566]/20 bg-[#e9eff6] text-[#0a3566]'
                }`}
              >
                <span className="relative flex h-2 w-2">
                  {liveTracking && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-80" />
                  )}
                  <span className={`relative inline-flex h-2 w-2 rounded-full ${liveTracking ? 'bg-white' : 'bg-[#0a3566]'}`} />
                </span>
                <LocateFixed className="h-3.5 w-3.5" />
                {liveTracking ? 'GPS Realtime ON' : 'Lacak lokasiku realtime'}
              </button>
            </div>

            {gpsStatus && (
              <div className="flex items-center justify-between rounded-xl bg-[#f5f7fa] px-3 py-1.5 text-[11px] font-semibold text-[#333333]">
                <span>{gpsStatus}</span>
                {gpsAccuracy !== null && <span className="num text-emerald-700">Akurasi ±{gpsAccuracy}m</span>}
              </div>
            )}

            <UnnesMapPicker
              pickup={pickup}
              dropoff={dropoff}
              activeTarget={activeTarget}
              onPickPoint={handleMapPick}
              onUseGps={toggleLiveGps}
              height={275}
            />

            {/* Quick campus spot chips for active target */}
            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              {UNNES_SPOTS.slice(0, 10).map((spot) => (
                <button
                  key={spot.id}
                  type="button"
                  onClick={() => handleMapPick(activeTarget, spot)}
                  className="anim-press shrink-0 rounded-full border border-slate-200 bg-[#f5f7fa] px-2.5 py-1 text-[11px] font-bold text-[#333333] hover:border-[#0a3566] hover:bg-[#e9eff6]"
                >
                  {spot.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-2xl bg-[#0a3566] px-3.5 py-2.5 text-xs text-white">
              <button
                type="button"
                onClick={() => setActiveTarget('pickup')}
                className={`min-w-0 rounded-lg px-2 py-1 text-left ${activeTarget === 'pickup' ? 'bg-white/15' : ''}`}
              >
                <div className="text-[10px] font-bold text-[#f7ca14]">A · {serviceType === 'anjem' ? 'JEMPUT' : 'BELI DI'}</div>
                <div className="truncate font-bold">{pickup.label}</div>
              </button>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#f7ca14]" />
              <button
                type="button"
                onClick={() => setActiveTarget('dropoff')}
                className={`min-w-0 rounded-lg px-2 py-1 text-right ${activeTarget === 'dropoff' ? 'bg-white/15' : ''}`}
              >
                <div className="text-[10px] font-bold text-[#f7ca14]">B · TUJUAN</div>
                <div className="truncate font-bold">{dropoff.label}</div>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2-Tier Verification Section */}
      <section id="verifikasi" className="mx-auto max-w-6xl px-4 py-14">
        <div className="mb-8 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div className="space-y-1.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#0a3566]">Keamanan &amp; Trust</span>
            <h2 className="text-2xl font-extrabold tracking-tight text-[#022638] sm:text-3xl">
              Dua tingkat badge driver UNNES
            </h2>
          </div>
          <p className="max-w-md text-sm text-[#333333]">
            Daftar dengan email kampus langsung siap narik tanpa ribet. Badge emas tambahan diberikan admin untuk driver pilihan.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div className="card-hover space-y-4 rounded-3xl border border-[#0a3566]/15 bg-white p-6">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0a3566]/20 bg-[#e9eff6] px-3 py-1 text-xs font-extrabold text-[#0a3566]">
                <BadgeCheck className="h-4 w-4" />
                Terverifikasi UNNES
              </span>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700">
                Otomatis
              </span>
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-[#022638]">Tier 1 — Cukup untuk langsung jadi driver</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#333333]">
                Begitu login dengan email resmi UNNES (<code className="rounded bg-slate-100 px-1 py-0.5 text-xs">@students.unnes.ac.id</code> atau <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">@mail.unnes.ac.id</code>), status driver otomatis aktif tanpa menunggu persetujuan admin.
              </p>
            </div>
            <ul className="space-y-2 text-xs font-semibold text-[#333333]">
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-[#0a3566]" /> Langsung bisa ambil order anjem &amp; jastip</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-[#0a3566]" /> Badge biru tampil di profil &amp; kartu pesanan</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-[#0a3566]" /> Diverifikasi di sisi server Supabase (tidak bisa dipalsukan)</li>
            </ul>
          </div>

          <div className="card-hover space-y-4 rounded-3xl border border-[#f7ca14] bg-[#fffdf2] p-6">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d4a400]/50 bg-[#f7ca14] px-3 py-1 text-xs font-extrabold text-[#022638]">
                <Award className="h-4 w-4" />
                Rekomendasi Admin
              </span>
              <span className="rounded-full bg-[#0a3566] px-2.5 py-0.5 text-[10px] font-extrabold text-[#f7ca14]">
                Opsional / Plus
              </span>
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-[#022638]">Tier 2 — Kepercayaan ekstra pilihan admin</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#333333]">
                Tingkat lanjutan khusus driver/jastiper yang aktif, responsif, dan direkomendasikan langsung oleh admin Nesstip. Diutamakan pada daftar driver aktif.
              </p>
            </div>
            <ul className="space-y-2 text-xs font-semibold text-[#333333]">
              <li className="flex items-center gap-2"><Sparkles className="h-4 w-4 shrink-0 text-[#b78900]" /> Tampil paling atas di daftar driver aktif</li>
              <li className="flex items-center gap-2"><Sparkles className="h-4 w-4 shrink-0 text-[#b78900]" /> Badge emas berdampingan dengan Terverifikasi UNNES</li>
              <li className="flex items-center gap-2"><Sparkles className="h-4 w-4 shrink-0 text-[#b78900]" /> Hanya bisa diberikan atau dicabut oleh Admin</li>
            </ul>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="cara-pesan" className="border-y border-[#0a3566]/10 bg-white py-14">
        <div className="mx-auto max-w-6xl px-4">
          <div className="mb-8 space-y-1.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#0a3566]">Alur Simpel</span>
            <h2 className="text-2xl font-extrabold tracking-tight text-[#022638] sm:text-3xl">
              Pesan selesai dalam 3 langkah
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {[
              {
                step: '01',
                icon: MapPin,
                title: 'Pilih titik di peta realtime',
                desc: 'Aktifkan GPS realtime atau tap langsung peta Sekaran. Jarak & acuan ongkir langsung terhitung otomatis.'
              },
              {
                step: '02',
                icon: Wallet,
                title: 'QRIS Dinamis atau COD',
                desc: 'QRIS driver otomatis diubah menjadi nominal terkunci sesuai harga kesepakatan akhir. Atau bayar tunai di tempat.'
              },
              {
                step: '03',
                icon: MessageCircle,
                title: 'Chat live & pantau status',
                desc: 'Ngobrol langsung dengan driver di dalam halaman order, pantau status Otw sampai selesai, lalu beri rating.'
              }
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="space-y-3 rounded-3xl border border-slate-200 bg-[#f5f7fa] p-6">
                  <div className="flex items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0a3566] text-[#f7ca14]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="num text-2xl font-extrabold text-[#0a3566]/20">{item.step}</span>
                  </div>
                  <h3 className="text-base font-extrabold text-[#022638]">{item.title}</h3>
                  <p className="text-sm leading-relaxed text-[#333333]">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Tariff Reference Table */}
      <section id="tarif" className="mx-auto max-w-6xl px-4 py-14">
        <div className="mb-8 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div className="space-y-1.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#0a3566]">Acuan Ongkir (Opsional)</span>
            <h2 className="text-2xl font-extrabold tracking-tight text-[#022638] sm:text-3xl">
              Acuan tarif zona UNNES
            </h2>
          </div>
          <p className="max-w-md text-sm text-[#333333]">
            Tarif di bawah hanya <strong>acuan awal</strong> — harga akhir ditentukan fleksibel oleh driver sesuai kesepakatan. Jastip biasanya mulai <strong>Rp 6.000</strong> (+<strong>Rp 2.000</strong> per tambahan tempat beli).
          </p>
        </div>

        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-[#0a3566] text-xs font-extrabold uppercase tracking-wider text-white">
                  <th className="px-5 py-3.5">Area / Zona</th>
                  <th className="px-5 py-3.5">Wilayah</th>
                  <th className="px-5 py-3.5 text-right">Acuan Anjem</th>
                  <th className="px-5 py-3.5 text-right">Acuan Jastip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {DEFAULT_ZONES.map((z) => (
                  <tr key={z.id} className="hover:bg-[#f5f7fa]">
                    <td className="px-5 py-3 font-bold text-[#022638]">{z.name}</td>
                    <td className="px-5 py-3">
                      <span className="rounded-full bg-[#e9eff6] px-2.5 py-0.5 text-[11px] font-bold text-[#0a3566]">
                        {z.area_group}
                      </span>
                    </td>
                    <td className="num px-5 py-3 text-right font-extrabold text-[#0a3566]">{fmtRp(z.base_fare)}</td>
                    <td className="num px-5 py-3 text-right font-extrabold text-[#755800]">{fmtRp(z.jastip_fee)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Popular Campus Spots & Jastip */}
      <section id="area" className="mx-auto max-w-6xl px-4 pb-14">
        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-[#0a3566]" />
              <h3 className="text-base font-extrabold text-[#022638]">Titik cepat di peta UNNES</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {UNNES_SPOTS.map((spot) => (
                <span
                  key={spot.id}
                  className="rounded-full border border-[#0a3566]/15 bg-[#f5f7fa] px-3 py-1.5 text-xs font-bold text-[#0a3566]"
                >
                  {spot.label}
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2">
              <ShoppingBag className="h-5 w-5 text-[#b78900]" />
              <h3 className="text-base font-extrabold text-[#022638]">Tujuan jastip favorit</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {POPULAR_JASTIP_SPOTS.map((place) => (
                <span
                  key={place}
                  className="rounded-full border border-[#f7ca14]/60 bg-[#fff9db] px-3 py-1.5 text-xs font-bold text-[#755800]"
                >
                  {place}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Bottom CTA Band */}
      <section className="mx-auto max-w-6xl px-4 pb-14">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-[#0a3566] p-8 text-white shadow-xl shadow-[#022638]/15 md:flex-row md:items-center md:p-10">
          <div className="max-w-xl space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-[#f7ca14]">
              <BadgeCheck className="h-3.5 w-3.5" />
              Email UNNES otomatis jadi driver terverifikasi
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Siap berangkat kuliah atau cari tambahan sebagai driver?
            </h2>
            <p className="text-sm text-blue-100/85">
              Masuk instan pakai Email OTP / Magic Link atau Google. Tidak ada biaya pendaftaran.
            </p>
          </div>
          <button
            type="button"
            onClick={scrollToLogin}
            className="anim-press inline-flex h-13 shrink-0 items-center justify-center gap-2.5 rounded-2xl bg-[#f7ca14] px-6 text-sm font-extrabold text-[#022638] shadow-sm hover:bg-[#f8ce31]"
          >
            <span>{isSupabaseConfigured ? 'Masuk sekarang' : 'Lihat panduan setup'}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* Footer with Privacy & Terms links */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <img src="/logo-unnes-emblem.png" alt="Logo UNNES" className="h-9 w-9 object-contain" />
            <div>
              <div className="text-sm font-extrabold text-[#022638]">Nesstip — Anjem &amp; Jastip UNNES</div>
              <p className="text-xs text-slate-500">Sekaran, Gunungpati, Kota Semarang · Inisiatif komunitas mahasiswa</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-slate-600">
            <a href="/privacy" onClick={(e) => goLegal(e, '/privacy')} className="hover:text-[#0a3566]">
              Kebijakan Privasi
            </a>
            <a href="/terms" onClick={(e) => goLegal(e, '/terms')} className="hover:text-[#0a3566]">
              Ketentuan Layanan
            </a>
            <a
              href="https://github.com/mocasus/nesstip"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#0a3566]"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
