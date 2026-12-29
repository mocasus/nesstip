import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Award, BadgeCheck, BellOff, Bike, BookOpen, Camera, CheckCircle2, Coffee, FileCheck2, HelpCircle, QrCode, RotateCcw, ScrollText, ShieldAlert, Swords, Upload, Users } from 'lucide-react';
import { getQuestSummary, loadClaimedQuestIds } from '../data/quests';
import { CS_WA_PHONE, getDriverBadges, validateWaPhone } from '../data/unnes';
import {
  fetchGoogleAvatarFromSession,
  formatBytes,
  uploadAvatar,
  uploadImage,
  uploadPrivateKtm,
  verifyWaNumberOnline
} from '../lib/nesstipApi';
import { decodeAndValidateQrisFile, validateQrisPayload } from '../lib/qris';
import { CsSupportButton } from './CsSupportButton';
import { PushToggleButton } from './PushToggleButton';
import { QrisGuideDialog } from './QrisGuideDialog';
import { QuestModal } from './QuestModal';
import { SavedPlacesCard } from './SavedPlacesCard';
import { VerificationBadges } from './VerificationBadges';

export function ProfilePanel({ profile, savedPlaces = [], orders = [], totalParticipants = 0, onSavedPlacesChange, onUpdateProfile, onOpenQna, onOpenPatchNotes, onOpenSupport, onGoDriver, onToast }) {
  const [fullName, setFullName] = useState(profile.full_name || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [vehicle, setVehicle] = useState(profile.vehicle_info || '');
  const [bio, setBio] = useState(profile.bio || '');
  const [qrisUrl, setQrisUrl] = useState(profile.qris_url || '');
  const [qrisPayload, setQrisPayload] = useState(profile.qris_payload || '');
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url || '');
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [ktmUploading, setKtmUploading] = useState(false);
  const [ktmPath, setKtmPath] = useState(profile.admin_verify_doc_url || '');
  const [verifyNote, setVerifyNote] = useState(profile.admin_verify_note || '');
  const [saving, setSaving] = useState(false);
  const [qrisError, setQrisError] = useState('');
  const [qrisGuideOpen, setQrisGuideOpen] = useState(false);
  const [questOpen, setQuestOpen] = useState(false);
  const [questClaimTick, setQuestClaimTick] = useState(0);
  const questSummary = useMemo(
    () =>
      getQuestSummary({
        profile,
        orders,
        savedPlaces,
        claimedIds: loadClaimedQuestIds(profile?.id)
      }),
    [profile, orders, savedPlaces, questOpen, questClaimTick]
  );
  const [justActivatedDriver, setJustActivatedDriver] = useState(false);
  const [highlightedStep, setHighlightedStep] = useState(null);
  const waInputRef = useRef(null);
  const vehicleInputRef = useRef(null);
  const qrisBoxRef = useRef(null);
  const qrisFileInputRef = useRef(null);
  const highlightTimerRef = useRef(null);

  useEffect(() => () => {
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
  }, []);

  // Sinkronkan field QRIS & profil jika berubah dari perangkat lain (Realtime / refresh tab)
  useEffect(() => {
    setQrisUrl(profile.qris_url || '');
  }, [profile.qris_url]);

  useEffect(() => {
    setQrisPayload(profile.qris_payload || '');
  }, [profile.qris_payload]);

  useEffect(() => {
    setAvatarUrl(profile.avatar_url || '');
  }, [profile.avatar_url]);

  useEffect(() => {
    setPhone(profile.phone || '');
  }, [profile.phone]);

  useEffect(() => {
    setFullName(profile.full_name || '');
  }, [profile.full_name]);

  useEffect(() => {
    setVehicle(profile.vehicle_info || '');
  }, [profile.vehicle_info]);

  useEffect(() => {
    setBio(profile.bio || '');
  }, [profile.bio]);

  const qrisValidation = validateQrisPayload(qrisPayload);
  const validDynamic = qrisValidation.ok;
  const hasStaticOnlyQris = Boolean(qrisUrl) && !validDynamic;
  const badges = getDriverBadges(profile);
  const adminStatus = badges.isAdminRecommended ? 'approved' : (profile.admin_verify_status || 'none');
  const isCustomAvatar =
    typeof avatarUrl === 'string' &&
    (avatarUrl.includes('/avatars/') || avatarUrl.startsWith('data:image/'));

  const handleUploadAvatar = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarUploading(true);
    try {
      const up = await uploadAvatar(profile.id, file);
      setAvatarUrl(up.url);
      await onUpdateProfile(profile.id, { avatar_url: up.url });
      const info =
        up.originalSize > 0 && up.compressedSize > 0
          ? ` (${formatBytes(up.originalSize)} → ${formatBytes(up.compressedSize)})`
          : '';
      onToast?.(`Foto profil diperbarui!${info}`, 'success');
    } catch (err) {
      onToast?.(err?.message || 'Gagal mengganti foto profil.', 'error');
    } finally {
      setAvatarUploading(false);
      e.target.value = '';
    }
  };

  const handleResetAvatar = async () => {
    setAvatarUploading(true);
    try {
      const googleAvatar = await fetchGoogleAvatarFromSession();
      setAvatarUrl(googleAvatar);
      await onUpdateProfile(profile.id, { avatar_url: googleAvatar });
      onToast?.(googleAvatar ? 'Foto profil dikembalikan ke avatar Google.' : 'Foto profil kustom dihapus.', 'success');
    } catch (err) {
      onToast?.(err?.message || 'Gagal mengembalikan foto profil.', 'error');
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleUploadKtm = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setKtmUploading(true);
    try {
      const path = await uploadPrivateKtm(profile.id, file);
      setKtmPath(path);
      onToast?.('Foto KTM terunggah secara privat.');
    } catch (err) {
      onToast?.(err?.message || 'Gagal mengunggah foto KTM.');
    } finally {
      setKtmUploading(false);
      e.target.value = '';
    }
  };

  const waCheck = validateWaPhone(phone);
  const waValid = waCheck.ok;

  const ensureOnlineWaValid = async (rawPhone) => {
    const check = validateWaPhone(rawPhone);
    if (!check.ok) {
      onToast?.(check.error || 'No. WhatsApp Indonesia wajib diisi dengan format valid.', 'warning');
      return '';
    }
    const online = await verifyWaNumberOnline(check.local);
    if (online && online.valid === false) {
      onToast?.(online.message || 'No. WhatsApp tidak valid.', 'warning');
      return '';
    }
    if (online && online.exists === false) {
      onToast?.(online.message || 'Nomor ini tidak terdaftar di WhatsApp. Gunakan nomor aktif.', 'warning');
      return '';
    }
    return check.local;
  };

  const handleRequestAdminVerify = async () => {
    if (!waValid) {
      onToast?.(waCheck.error || 'Wajib isi No. WhatsApp Indonesia yang valid (contoh: 081234567890).', 'warning');
      return;
    }
    if (!vehicle.trim()) {
      onToast?.('Wajib isi kendaraan terlebih dahulu.', 'warning');
      return;
    }
    if (!ktmPath) {
      onToast?.('Wajib unggah foto KTM / identitas untuk review admin.');
      return;
    }
    setSaving(true);
    try {
      const normalizedPhone = await ensureOnlineWaValid(phone);
      if (!normalizedPhone) return;
      setPhone(normalizedPhone);
      await onUpdateProfile(profile.id, {
        full_name: fullName.trim() || profile.full_name,
        phone: normalizedPhone,
        vehicle_info: vehicle.trim(),
        bio: bio.trim(),
        qris_url: qrisUrl,
        qris_payload: qrisPayload.trim(),
        admin_verify_status: 'pending',
        admin_verify_doc_url: ktmPath,
        admin_verify_note: verifyNote.trim(),
        admin_verify_requested_at: new Date().toISOString()
      });
      onToast?.('Pengajuan Rekomendasi Admin terkirim! Pantau statusnya di sini.');
    } catch (err) {
      onToast?.(err?.message || 'Gagal mengirim pengajuan verifikasi.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!waValid) {
      onToast?.(waCheck.error || 'No. WhatsApp wajib diisi dengan format valid (contoh: 081234567890).', 'warning');
      return;
    }
    if (qrisPayload.trim() && !validDynamic) {
      setQrisError(qrisValidation.reason);
      onToast?.(`Kode QRIS tidak valid: ${qrisValidation.reason}`, 'error');
      return;
    }
    setQrisError('');
    setSaving(true);
    try {
      const normalizedPhone = await ensureOnlineWaValid(phone);
      if (!normalizedPhone) return;
      setPhone(normalizedPhone);
      await onUpdateProfile(profile.id, {
        full_name: fullName.trim() || profile.full_name,
        phone: normalizedPhone,
        vehicle_info: vehicle.trim(),
        bio: bio.trim(),
        qris_url: qrisUrl,
        qris_payload: qrisPayload.trim()
      });
      onToast?.('Profil disimpan.', 'success');
    } catch (err) {
      onToast?.(err?.message || 'Gagal menyimpan profil.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleApplyDriver = async () => {
    if (!waValid) {
      onToast?.(waCheck.error || 'Isi No. WhatsApp Indonesia yang valid dulu untuk mengaktifkan driver.', 'warning');
      return;
    }
    if (!vehicle.trim()) {
      onToast?.('Isi info kendaraan dulu untuk mengaktifkan driver.', 'warning');
      return;
    }
    if (!validDynamic) {
      const reason = hasStaticOnlyQris
        ? 'QRIS yang tersimpan masih statis (belum terbaca otomatis). Upload ulang screenshot QRIS yang jelas agar bisa berubah menjadi QRIS Dinamis.'
        : qrisValidation.reason;
      setQrisError(reason);
      onToast?.(reason, 'error');
      return;
    }
    setQrisError('');
    setSaving(true);
    try {
      const normalizedPhone = await ensureOnlineWaValid(phone);
      if (!normalizedPhone) return;
      setPhone(normalizedPhone);
      await onUpdateProfile(profile.id, {
        full_name: fullName.trim() || profile.full_name,
        phone: normalizedPhone,
        vehicle_info: vehicle.trim(),
        bio: bio.trim(),
        qris_url: qrisUrl,
        qris_payload: qrisPayload.trim(),
        role: profile.role === 'admin' ? 'admin' : 'driver',
        driver_status: 'approved'
      });
      setJustActivatedDriver(true);
      onToast?.('Mode driver aktif! Sekarang kamu bisa menerima order anjem & jastip.', 'success');
    } catch (err) {
      onToast?.(err?.message || 'Gagal mengaktifkan mode driver.');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadQris = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setQrisError('');
    try {
      // Validasi & decode EMVCo + CRC16 DULU sebelum menyimpan gambar ke server (auto-tolak jika tidak valid!)
      const check = await decodeAndValidateQrisFile(file);
      if (!check.ok) {
        setQrisError(check.reason);
        setQrisGuideOpen(true);
        onToast?.(check.reason, 'error');
        return;
      }

      const url = await uploadImage('driver-qris', file, `qris-${profile.id}`);
      setQrisUrl(url);
      setQrisPayload(check.payload);
      await onUpdateProfile(profile.id, { qris_url: url, qris_payload: check.payload });
      const merchantLabel = check.validation?.merchantName ? ` (${check.validation.merchantName})` : '';
      onToast?.(`QRIS Dinamis tervalidasi${merchantLabel} & tersimpan otomatis ke semua perangkat.`, 'success');
    } catch (err) {
      const msg = err?.message || 'Gagal mengunggah atau memvalidasi QRIS.';
      setQrisError(msg);
      onToast?.(msg, 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const isDriverApproved = profile.driver_status === 'approved' || profile.role === 'admin';
  const driverSteps = [
    {
      id: 'wa',
      label: 'No. WhatsApp aktif',
      desc: waValid ? `+${waCheck.normalized}` : 'Untuk komunikasi & notif order',
      ok: waValid
    },
    {
      id: 'vehicle',
      label: 'Info kendaraan',
      desc: vehicle.trim() ? vehicle.trim() : 'Contoh: Beat Hitam · H 1234 AB',
      ok: Boolean(vehicle.trim())
    },
    {
      id: 'qris',
      label: 'QRIS Dinamis valid',
      desc: validDynamic
        ? `Siap · ${qrisValidation.merchantName}`
        : hasStaticOnlyQris
          ? 'Masih statis — upload ulang'
          : 'Auto-tolak jika belum valid',
      ok: validDynamic
    }
  ];
  const driverReadyCount = driverSteps.filter((s) => s.ok).length;
  const firstMissingStep = driverSteps.find((s) => !s.ok) || null;
  const allDriverReady = driverReadyCount === driverSteps.length;

  const focusStep = (stepId) => {
    const targetRef = stepId === 'wa' ? waInputRef : stepId === 'vehicle' ? vehicleInputRef : qrisBoxRef;
    const el = targetRef.current;
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (stepId === 'wa' || stepId === 'vehicle') {
      setTimeout(() => el.focus({ preventScroll: true }), 220);
    }
    setHighlightedStep(stepId);
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => setHighlightedStep(null), 1800);
  };

  return (
    <div className="anim-panel mx-auto max-w-6xl space-y-4 pb-8">
      {/* Compact Profile Hero + Clickable 3-Chip Readiness Strip */}
      <section className="surface-card relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-[linear-gradient(90deg,#022638_0%,#0a3566_65%,#f7ca14_100%)]" aria-hidden="true" />
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-4">
            <div className="flex flex-col items-center gap-1.5">
              <label
                title="Ganti foto profil (opsional)"
                className="group relative h-16 w-16 cursor-pointer overflow-hidden rounded-2xl border border-slate-200 bg-[#0a3566] shadow-xs sm:h-[72px] sm:w-[72px]"
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={profile.full_name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-2xl font-extrabold text-[#f7ca14]">
                    {(profile.full_name || 'N').charAt(0).toUpperCase()}
                  </div>
                )}
                <span className="absolute inset-0 flex items-center justify-center bg-[#022638]/55 text-white opacity-0 transition-opacity group-hover:opacity-100">
                  <Camera className="h-5 w-5" />
                </span>
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  disabled={avatarUploading}
                  onChange={handleUploadAvatar}
                />
              </label>
              <div className="flex items-center gap-1">
                <label className="cursor-pointer rounded-md bg-[#e9eff6] px-2 py-0.5 text-[10px] font-bold text-[#0a3566] hover:bg-[#dce6f2]">
                  {avatarUploading ? 'Upload...' : 'Ganti'}
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    disabled={avatarUploading}
                    onChange={handleUploadAvatar}
                  />
                </label>
                {isCustomAvatar && (
                  <button
                    type="button"
                    disabled={avatarUploading}
                    onClick={handleResetAvatar}
                    title="Kembalikan ke avatar Google"
                    className="flex h-5 w-5 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100"
                  >
                    <RotateCcw className="h-2.5 w-2.5" />
                  </button>
                )}
              </div>
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <h2 className="truncate text-lg font-extrabold tracking-tight text-[#022638] sm:text-xl">
                {profile.full_name}
              </h2>
              <p className="truncate text-xs text-slate-500">{profile.email}</p>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                <span className="rounded-md bg-[#e9eff6] px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#0a3566]">
                  {profile.role}
                </span>
                {profile.driver_status === 'approved' && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                    <CheckCircle2 className="h-3 w-3" /> Driver aktif
                  </span>
                )}
                {profile.driver_status === 'pending' && (
                  <span className="rounded-md bg-[#fff6cf] px-2 py-0.5 text-[10px] font-bold text-[#755800]">
                    Menunggu approval admin
                  </span>
                )}
              </div>
              <VerificationBadges profile={profile} compact className="pt-0.5" />
            </div>
          </div>

          {/* Clickable 3-Chip Readiness Indicator (compact, clean, zero crowding!) */}
          <div className="grid grid-cols-3 gap-2 sm:shrink-0">
            {driverSteps.map((step) => (
              <button
                key={step.id}
                type="button"
                onClick={() => focusStep(step.id)}
                className={`anim-press rounded-xl border px-3 py-2 text-center text-[10px] font-extrabold transition-colors ${
                  step.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100/70'
                    : 'border-amber-200 bg-[#fffdf2] text-[#755800] hover:bg-[#fff6cf]'
                }`}
              >
                <div className="flex items-center justify-center gap-1">
                  <span className={`h-1.5 w-1.5 rounded-full ${step.ok ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                  <span>{step.id === 'wa' ? 'WhatsApp' : step.id === 'vehicle' ? 'Kendaraan' : 'QRIS'}</span>
                </div>
                <span className="mt-0.5 block text-[9px] font-bold opacity-80">
                  {step.ok ? 'Siap' : 'Lengkapi'}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Compact inline success strip right after activating driver mode */}
      {justActivatedDriver && isDriverApproved && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3">
          <div className="flex items-center gap-2.5 text-xs font-semibold text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>Mode driver aktif! Buka Panel Driver untuk mulai menerima order.</span>
          </div>
          {onGoDriver && (
            <button
              type="button"
              onClick={onGoDriver}
              className="anim-press inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-[#0a3566] px-3.5 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
            >
              <span>Panel Driver</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </section>
      )}

      {/* Spacious 2-Column Desktop Grid */}
      <div className="grid items-start gap-4 lg:grid-cols-[1.18fr_0.82fr]">
        {/* Left Column: Main Profile Form + QRIS */}
        <div className="space-y-4">
          <div className="surface-card space-y-4 rounded-3xl border border-slate-200/80 bg-white p-5">
            {/* 2-Tier Verification Info */}
            <div className="grid gap-2 rounded-2xl border border-[#0a3566]/10 bg-[#f5f7fa] p-3 sm:grid-cols-2">
              <div className="flex items-start gap-2">
                <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0a3566]" />
                <div className="text-[11px] leading-relaxed text-[#333333]">
                  <strong className="text-[#0a3566]">Terverifikasi UNNES</strong>{' '}
                  {badges.isUnnesVerified
                    ? '(Aktif)'
                    : '— opsional, tidak wajib untuk jadi driver (email @students.unnes.ac.id hanya otomatis terverifikasi lebih cepat).'}
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Award className="mt-0.5 h-4 w-4 shrink-0 text-[#b78900]" />
                <div className="text-[11px] leading-relaxed text-[#333333]">
                  <strong className="text-[#022638]">Rekomendasi Admin</strong>{' '}
                  {badges.isAdminRecommended ? '(Aktif)' : '— badge prioritas opsional.'}
                </div>
              </div>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#333333]">Nama lengkap</span>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-[#0a3566]"
              />
            </label>
            <label className="block space-y-1">
              <span className="flex items-center gap-1.5 text-xs font-bold text-[#333333]">
                No. HP / WhatsApp
                <span className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${waValid ? 'bg-emerald-100 text-emerald-800' : 'bg-[#fff6cf] text-[#755800]'}`}>
                  {waValid ? 'Valid' : 'Wajib'}
                </span>
              </span>
              <input
                ref={waInputRef}
                type="tel"
                inputMode="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/[^\d+\s-]/g, '').slice(0, 18))}
                placeholder="08xxxxxxxxxx"
                className={`num h-10 w-full rounded-xl border px-3 text-sm outline-none transition-shadow focus:border-[#0a3566] ${
                  highlightedStep === 'wa'
                    ? 'border-[#0a3566] ring-4 ring-[#f7ca14]/45'
                    : phone && !waValid
                      ? 'border-amber-400 bg-[#fffdf4]'
                      : 'border-slate-300'
                }`}
              />
              {waValid ? (
                <span className="block text-[10px] font-semibold text-emerald-700">
                  Terdeteksi: <span className="num">+{waCheck.normalized}</span> — akan diverifikasi saat simpan.
                </span>
              ) : (
                <span className="block text-[10px] font-semibold text-[#755800]">
                  {phone ? waCheck.error : 'Wajib diisi (cth: 081234567890) agar bisa memesan atau menjadi driver.'}
                </span>
              )}
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-bold text-[#333333]">Kendaraan (untuk driver/jastiper)</span>
            <input
              ref={vehicleInputRef}
              value={vehicle}
              onChange={(e) => setVehicle(e.target.value)}
              placeholder="Contoh: Honda Beat Hitam · H 4821 AB"
              className={`h-10 w-full rounded-xl border px-3 text-sm outline-none transition-shadow focus:border-[#0a3566] ${
                highlightedStep === 'vehicle'
                  ? 'border-[#0a3566] ring-4 ring-[#f7ca14]/45'
                  : 'border-slate-300'
              }`}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-bold text-[#333333]">Jam aktif / catatan</span>
            <input
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Contoh: Aktif Sekaran–Kampus 07.00–21.00"
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-[#0a3566]"
            />
          </label>

          <div
            ref={qrisBoxRef}
            className={`space-y-2.5 rounded-2xl border bg-[#f5f7fa] p-3.5 transition-shadow ${
              highlightedStep === 'qris'
                ? 'border-[#0a3566] ring-4 ring-[#f7ca14]/45'
                : 'border-[#0a3566]/15'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#022638]">
                <QrCode className="h-4 w-4 text-[#0a3566]" /> QRIS Dinamis Driver
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setQrisGuideOpen(true)}
                  className="anim-press inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-600 hover:bg-slate-50"
                >
                  <HelpCircle className="h-3.5 w-3.5 text-[#0a3566]" />
                  <span>Tata cara</span>
                </button>
                <label className="anim-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#0a3566] bg-white px-2.5 text-xs font-bold text-[#0a3566]">
                  <Upload className="h-3.5 w-3.5" /> {uploading ? 'Membaca QR...' : 'Upload foto QRIS'}
                  <input
                    ref={qrisFileInputRef}
                    type="file"
                    accept="image/*"
                    hidden
                    disabled={uploading}
                    onChange={handleUploadQris}
                  />
                </label>
              </div>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-600">
              Upload screenshot QRIS statis asli (DANA/GoPay/OVO/ShopeePay/m-Banking). Sistem otomatis mengecek format <strong>EMVCo + CRC16</strong> dan <strong>menolak foto buram / bukan QRIS</strong> agar semua pembayaran driver menjadi QRIS Dinamis nominal pas.
            </p>
            {validDynamic ? (
              <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>QRIS Dinamis valid · {qrisValidation.merchantName}</span>
                {qrisValidation.isDynamic && (
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-900">
                    Dinamis
                  </span>
                )}
              </div>
            ) : hasStaticOnlyQris ? (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-800">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>
                  Foto QRIS lama kamu <strong>belum terbaca otomatis (masih statis)</strong>. Upload ulang screenshot QRIS yang terang, lurus, dan tidak terpotong agar bisa mengaktifkan mode driver &amp; menerima order.
                </span>
              </div>
            ) : null}
            {qrisError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-800">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <div className="space-y-1">
                  <p>{qrisError}</p>
                  <button
                    type="button"
                    onClick={() => setQrisGuideOpen(true)}
                    className="font-extrabold underline hover:text-rose-950"
                  >
                    Lihat tata cara upload QRIS yang benar
                  </button>
                </div>
              </div>
            )}
            {qrisUrl && (
              <img src={qrisUrl} alt="QRIS Pribadi" className="max-h-36 rounded-xl border border-slate-200 bg-white object-contain" />
            )}
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-slate-500">Kode EMVCo QRIS (otomatis terisi &amp; diverifikasi CRC16)</span>
              <textarea
                rows={2}
                value={qrisPayload}
                onChange={(e) => {
                  setQrisPayload(e.target.value);
                  if (qrisError) setQrisError('');
                }}
                placeholder="000201010211..."
                className={`w-full rounded-xl border bg-white p-2 text-[11px] font-mono outline-none focus:border-[#0a3566] ${
                  qrisPayload.trim() && !validDynamic ? 'border-rose-300' : 'border-slate-300'
                }`}
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="anim-press h-10 rounded-xl bg-[#0a3566] px-5 text-sm font-extrabold text-white hover:bg-[#022638]"
            >
              Simpan profil
            </button>
            {!isDriverApproved && (
              <button
                type="button"
                disabled={saving}
                onClick={() => (allDriverReady ? handleApplyDriver() : focusStep(firstMissingStep.id))}
                className={`anim-press inline-flex h-10 items-center gap-1.5 rounded-xl px-5 text-sm font-extrabold ${
                  allDriverReady
                    ? 'bg-[#f7ca14] text-[#022638] hover:bg-[#f8ce31]'
                    : 'border border-[#0a3566]/20 bg-[#fff9db] text-[#755800] hover:bg-[#fff3b8]'
                }`}
              >
                <Bike className="h-4 w-4" />
                {allDriverReady
                  ? 'Aktifkan mode driver'
                  : `Lengkapi ${driverSteps.length - driverReadyCount} syarat driver`}
              </button>
            )}
          </div>
        </form>
      </div>
      </div>

      {/* Right Column: Badge Rekomendasi Admin + Push + Saved Places + Help */}
      <div className="space-y-4">
      {/* Tier 2 Rekomendasi Admin Request & Progress Tracker */}
      <div className="space-y-4 rounded-3xl border border-[#f7ca14]/80 bg-[#fffdf4] p-5 sm:p-6">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Award className="h-5 w-5 shrink-0 text-[#b78900]" />
            <h3 className="text-sm font-extrabold leading-snug text-[#022638]">
              Badge Rekomendasi Admin{' '}
              <span className="ml-1 inline-block rounded-full border border-amber-200/80 bg-white px-2 py-0.5 align-middle text-[10px] font-bold text-slate-500">
                Opsional
              </span>
            </h3>
          </div>
          <span
            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
              adminStatus === 'approved'
                ? 'bg-emerald-100 text-emerald-800'
                : adminStatus === 'pending'
                  ? 'bg-[#f7ca14] text-[#022638]'
                  : adminStatus === 'rejected'
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-slate-200 text-slate-700'
            }`}
          >
            {adminStatus === 'approved'
              ? 'Disetujui'
              : adminStatus === 'pending'
                ? 'Menunggu review'
                : adminStatus === 'rejected'
                  ? 'Ditolak'
                  : 'Belum diajukan'}
          </span>
        </div>

        {/* 3-Step Visual Progress */}
        <div className="grid grid-cols-3 gap-2 text-center text-[10px] font-bold">
          {[
            { id: 'draft', label: '1. Kirim data & KTM', active: true },
            { id: 'pending', label: '2. Review admin', active: adminStatus === 'pending' || adminStatus === 'approved' || adminStatus === 'rejected' },
            { id: 'done', label: adminStatus === 'rejected' ? '3. Ditolak' : '3. Badge aktif', active: adminStatus === 'approved' || adminStatus === 'rejected' }
          ].map((step) => (
            <div key={step.id} className="space-y-1">
              <div
                className={`h-1.5 rounded-full ${
                  step.id === 'done' && adminStatus === 'rejected'
                    ? 'bg-rose-500'
                    : step.active
                      ? 'bg-[#0a3566]'
                      : 'bg-slate-200'
                }`}
              />
              <span className={step.active ? 'text-[#022638]' : 'text-slate-400'}>{step.label}</span>
            </div>
          ))}
        </div>

        {adminStatus === 'approved' ? (
          <p className="flex items-center gap-2 rounded-2xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Selamat! Akunmu sudah memiliki badge emas <strong>Rekomendasi Admin</strong> dan tampil paling atas di daftar driver.
          </p>
        ) : (
          <div className="space-y-3 text-xs">
            {adminStatus === 'rejected' && (
              <div className="flex items-start gap-2 rounded-xl bg-rose-50 p-3 font-semibold text-rose-700">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="space-y-0.5">
                  <p>Pengajuan sebelumnya ditolak. Pastikan No. WA aktif, info kendaraan jelas, dan foto KTM terbaca sebelum mengajukan ulang.</p>
                  {profile.admin_verify_note && (
                    <p className="text-[11px] text-rose-800">
                      <strong>Alasan admin:</strong> {profile.admin_verify_note}
                    </p>
                  )}
                </div>
              </div>
            )}

            <p className="text-slate-600">
              Wajib melengkapi <strong>No. WA</strong>, <strong>kendaraan</strong> (di form profil atas), dan <strong>foto KTM/identitas</strong>. Foto disimpan di bucket privat — hanya kamu &amp; admin yang bisa melihat.
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <label className="anim-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#0a3566] bg-white px-3 font-bold text-[#0a3566]">
                <Upload className="h-3.5 w-3.5" />
                {ktmUploading ? 'Mengunggah...' : ktmPath ? 'Ganti foto KTM' : 'Upload foto KTM'}
                <input type="file" accept="image/*" hidden disabled={ktmUploading} onChange={handleUploadKtm} />
              </label>
              {ktmPath && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                  <FileCheck2 className="h-3.5 w-3.5" /> Foto KTM siap
                </span>
              )}
            </div>

            <input
              value={verifyNote}
              onChange={(e) => setVerifyNote(e.target.value)}
              placeholder="Catatan tambahan opsional (cth: jurusan / jam rutin)"
              className="h-10 w-full rounded-xl border border-amber-200 bg-white px-3 text-xs outline-none focus:border-[#0a3566]"
            />

            <button
              type="button"
              disabled={saving || ktmUploading || adminStatus === 'pending'}
              onClick={handleRequestAdminVerify}
              className="anim-press inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] disabled:opacity-55"
            >
              <Award className="h-4 w-4" />
              {adminStatus === 'pending' ? 'Menunggu review admin...' : 'Ajukan Rekomendasi Admin'}
            </button>
          </div>
        )}
      </div>

      {/* Compact Solo Leveling Quest Button (non-intrusive!) */}
      <button
        type="button"
        onClick={() => setQuestOpen(true)}
        className="anim-press group flex w-full items-center justify-between gap-3 rounded-3xl border border-[#0a3566]/15 bg-gradient-to-r from-[#021b2b] via-[#0a3566] to-[#022638] px-5 py-4 text-left text-white shadow-sm transition-transform hover:brightness-105"
      >
        <div className="flex min-w-0 items-center gap-3.5">
          <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 text-base font-black ${questSummary.rankInfo.badgeCls} ${questSummary.rankInfo.ringCls}`}>
            {questSummary.rankInfo.rank}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#f7ca14]">
                <Swords className="h-3 w-3" /> Quest Hunter
              </span>
              {questSummary.claimableCount > 0 && (
                <span className="num rounded-full bg-rose-600 px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                  {questSummary.claimableCount} siap klaim
                </span>
              )}
            </div>
            <div className="mt-0.5 truncate text-sm font-extrabold">
              Lv.{questSummary.rankInfo.level} · {questSummary.rankInfo.title}
            </div>
            <div className="mt-1 flex items-center gap-2 text-[10.5px] font-semibold text-blue-100/85">
              <span className="inline-flex items-center gap-1">
                <Users className="h-3 w-3 text-[#f7ca14]" />
                <span className="num">{Math.max(1, Number(totalParticipants || 0)).toLocaleString('id-ID')}</span> peserta tergabung
              </span>
              <span>·</span>
              <span className="num text-[#f7ca14]">{questSummary.rankInfo.xp} XP</span>
            </div>
          </div>
        </div>
        <span className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-white/12 px-3 text-xs font-extrabold text-[#f7ca14] transition-colors group-hover:bg-[#f7ca14] group-hover:text-[#022638]">
          Buka
          <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </button>

      <PushToggleButton userId={profile.id} onToast={onToast} />

      {/* Preferensi Pengingat Email & WA (Stop / Opt-out) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-5">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${profile.reminder_opt_out ? 'bg-slate-100 text-slate-500' : 'bg-emerald-50 text-emerald-700'}`}>
            <BellOff className="h-4 w-4" />
          </span>
          <div className="min-w-0 space-y-0.5">
            <h3 className="text-sm font-extrabold text-[#022638]">Pengingat Email &amp; WA</h3>
            <p className="text-xs text-slate-500">
              {profile.reminder_opt_out
                ? 'Nonaktif — kamu tidak akan menerima email/DM pengingat otomatis.'
                : 'Aktif — menerima pengingat berkala jika lama belum memakai Nesstip.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={async () => {
            const nextOptOut = !profile.reminder_opt_out;
            await onUpdateProfile(profile.id, { reminder_opt_out: nextOptOut });
            onToast?.(
              nextOptOut
                ? 'Pengingat email & WA dimatikan.'
                : 'Pengingat email & WA diaktifkan kembali.',
              'info'
            );
          }}
          className={`anim-press h-9 shrink-0 rounded-xl px-3.5 text-xs font-extrabold ${
            profile.reminder_opt_out
              ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              : 'border border-slate-200 bg-slate-100 text-slate-700 hover:bg-rose-50 hover:text-rose-700'
          }`}
        >
          {profile.reminder_opt_out ? 'Aktifkan lagi' : 'Matikan (STOP)'}
        </button>
      </div>

      <SavedPlacesCard
        userId={profile.id}
        savedPlaces={savedPlaces}
        onChange={onSavedPlacesChange}
        onToast={onToast}
      />

      {/* Bantuan & Tutorial Inline Card */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-5">
        <div className="space-y-0.5">
          <h3 className="text-sm font-extrabold text-[#022638]">Butuh bantuan atau panduan?</h3>
          <p className="text-xs text-slate-500">
            Baca tutorial lengkap di halaman QnA atau hubungi CS WA ({CS_WA_PHONE}).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {onOpenSupport && (
            <button
              type="button"
              onClick={onOpenSupport}
              className="anim-press inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-extrabold text-[#022638] hover:bg-[#fffdf2]"
            >
              <Coffee className="h-4 w-4 text-[#b78900]" /> Dukung Nesstip
            </button>
          )}
          {onOpenPatchNotes && (
            <button
              type="button"
              onClick={onOpenPatchNotes}
              className="anim-press inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#f7ca14] bg-[#fffdf2] px-4 text-xs font-extrabold text-[#755800] hover:bg-[#fff6cf]"
            >
              <ScrollText className="h-4 w-4" /> Patch Notes
            </button>
          )}
          {onOpenQna && (
            <button
              type="button"
              onClick={onOpenQna}
              className="anim-press inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#0a3566]/20 bg-[#eef3f8] px-4 text-xs font-extrabold text-[#0a3566] hover:bg-[#dce6f2]"
            >
              <BookOpen className="h-4 w-4" /> QnA &amp; Tutorial
            </button>
          )}
          <CsSupportButton label="Chat CS WA" />
        </div>
      </div>
      </div>
      </div>

      <QrisGuideDialog
        open={qrisGuideOpen}
        errorText={qrisError}
        onClose={() => setQrisGuideOpen(false)}
        onPickFile={() => qrisFileInputRef.current?.click()}
      />

      <QuestModal
        open={questOpen}
        profile={profile}
        orders={orders}
        savedPlaces={savedPlaces}
        totalParticipants={totalParticipants}
        onClose={() => {
          setQuestOpen(false);
          setQuestClaimTick((t) => t + 1);
        }}
        onToast={onToast}
      />
    </div>
  );
}
