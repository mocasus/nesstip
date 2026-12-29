import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BadgeCheck,
  BellOff,
  Bike,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Coffee,
  FileCheck2,
  HelpCircle,
  MessageCircle,
  QrCode,
  RotateCcw,
  ScrollText,
  Settings,
  ShieldAlert,
  Swords,
  Upload,
  User,
  Users
} from 'lucide-react';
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
import { SlidingSegmented } from './SlidingSegmented';
import { VerificationBadges } from './VerificationBadges';

export function ProfilePanel({
  profile,
  savedPlaces = [],
  orders = [],
  totalParticipants = 0,
  onSavedPlacesChange,
  onUpdateProfile,
  onOpenQna,
  onOpenPatchNotes,
  onOpenSupport,
  onGoDriver,
  onGoOrders,
  onCreateOrder,
  onToast
}) {
  const [section, setSection] = useState('akun');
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
  const [showRawQris, setShowRawQris] = useState(false);
  const [adminCardOpen, setAdminCardOpen] = useState(
    () => (profile.admin_verify_status && profile.admin_verify_status !== 'none')
  );
  const [questOpen, setQuestOpen] = useState(false);
  const [questClaimTick, setQuestClaimTick] = useState(0);
  const [justActivatedDriver, setJustActivatedDriver] = useState(false);
  const [highlightedStep, setHighlightedStep] = useState(null);

  const waInputRef = useRef(null);
  const vehicleInputRef = useRef(null);
  const qrisBoxRef = useRef(null);
  const qrisFileInputRef = useRef(null);
  const savedPlacesRef = useRef(null);
  const highlightTimerRef = useRef(null);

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
      focusStep('wa');
      return;
    }
    if (!vehicle.trim()) {
      onToast?.('Wajib isi kendaraan terlebih dahulu.', 'warning');
      focusStep('vehicle');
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
    if (e?.preventDefault) e.preventDefault();
    if (!waValid) {
      onToast?.(waCheck.error || 'No. WhatsApp wajib diisi dengan format valid (contoh: 081234567890).', 'warning');
      focusStep('wa');
      return;
    }
    if (qrisPayload.trim() && !validDynamic) {
      setQrisError(qrisValidation.reason);
      setShowRawQris(true);
      onToast?.(`Kode QRIS tidak valid: ${qrisValidation.reason}`, 'error');
      focusStep('qris');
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
      focusStep('wa');
      return;
    }
    if (!vehicle.trim()) {
      onToast?.('Isi info kendaraan dulu untuk mengaktifkan driver.', 'warning');
      focusStep('vehicle');
      return;
    }
    if (!validDynamic) {
      const reason = hasStaticOnlyQris
        ? 'QRIS yang tersimpan masih statis (belum terbaca otomatis). Upload ulang screenshot QRIS yang jelas agar bisa berubah menjadi QRIS Dinamis.'
        : qrisValidation.reason;
      setQrisError(reason);
      onToast?.(reason, 'error');
      focusStep('qris');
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
    { id: 'wa', label: 'WhatsApp', ok: waValid },
    { id: 'vehicle', label: 'Kendaraan', ok: Boolean(vehicle.trim()) },
    { id: 'qris', label: 'QRIS Dinamis', ok: validDynamic }
  ];
  const driverReadyCount = driverSteps.filter((s) => s.ok).length;
  const firstMissingStep = driverSteps.find((s) => !s.ok) || null;
  const allDriverReady = driverReadyCount === driverSteps.length;

  const focusStep = (stepId) => {
    const targetTab = stepId === 'wa' || stepId === 'places' ? 'akun' : 'driver';
    setSection(targetTab);
    setTimeout(() => {
      const targetRef =
        stepId === 'wa'
          ? waInputRef
          : stepId === 'vehicle'
            ? vehicleInputRef
            : stepId === 'places'
              ? savedPlacesRef
              : qrisBoxRef;
      const el = targetRef.current;
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (stepId === 'wa' || stepId === 'vehicle') {
        setTimeout(() => el.focus({ preventScroll: true }), 180);
      }
      if (stepId !== 'places') {
        setHighlightedStep(stepId);
        if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
        highlightTimerRef.current = setTimeout(() => setHighlightedStep(null), 1800);
      }
    }, 60);
  };

  const handleQuestNavigate = (actionType) => {
    if (actionType === 'profile_wa') focusStep('wa');
    else if (actionType === 'profile_places') focusStep('places');
    else if (actionType === 'profile_vehicle') focusStep('vehicle');
    else if (actionType === 'profile_qris') focusStep('qris');
    else if (actionType === 'profile_driver') setSection('driver');
    else if (actionType === 'driver') onGoDriver?.();
    else if (actionType === 'orders') onGoOrders?.();
    else if (actionType === 'create_anjem') onCreateOrder?.('anjem');
    else if (actionType === 'create_jastip') onCreateOrder?.('jastip');
  };

  const tabOptions = [
    {
      value: 'akun',
      label: 'Akun',
      icon: User,
      extra: !waValid ? <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-label="Perlu dilengkapi" /> : null
    },
    {
      value: 'driver',
      label: 'Driver',
      icon: Bike,
      extra:
        !isDriverApproved && !allDriverReady ? (
          <span className="num rounded-full bg-amber-100 px-1.5 py-px text-[9px] font-extrabold text-[#755800]">
            {driverReadyCount}/3
          </span>
        ) : isDriverApproved ? (
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-label="Driver aktif" />
        ) : null
    },
    {
      value: 'pengaturan',
      label: 'Pengaturan',
      icon: Settings
    }
  ];

  const participantsCount = Math.max(1, Number(totalParticipants || 0)).toLocaleString('id-ID');

  return (
    <div className="anim-panel mx-auto max-w-3xl space-y-4 pb-10">
      {/* 1. Compact, Calm Profile Hero */}
      <section className="surface-card relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white px-5 py-5 sm:px-6">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-[linear-gradient(90deg,#022638_0%,#0a3566_65%,#f7ca14_100%)]"
          aria-hidden="true"
        />
        <div className="flex items-center gap-4">
          <div className="flex shrink-0 flex-col items-center gap-1.5">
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
              <label className="cursor-pointer rounded-md bg-[#eef3f8] px-2 py-0.5 text-[10px] font-bold text-[#0a3566] hover:bg-[#dce6f2]">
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
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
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
                  Menunggu approval
                </span>
              )}
            </div>
            <VerificationBadges profile={profile} compact className="pt-0.5" />
          </div>
        </div>
      </section>

      {/* 2. Sleek 1-Line Quest Hunter Button (compact, non-intrusive) */}
      <button
        type="button"
        onClick={() => setQuestOpen(true)}
        className="anim-press group flex w-full items-center justify-between gap-3 rounded-2xl border border-[#0a3566]/15 bg-[linear-gradient(120deg,#021523_0%,#0a3566_70%,#022235_100%)] px-4 py-3 text-left text-white shadow-xs transition-transform hover:brightness-105"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-sm font-black ${questSummary.rankInfo.badgeCls} ${questSummary.rankInfo.ringCls}`}>
            {questSummary.rankInfo.rank}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#f7ca14]">
                <Swords className="h-3 w-3" /> Quest Hunter
              </span>
              <span className="text-xs font-extrabold text-white">
                · Lv.{questSummary.rankInfo.level}
              </span>
              {questSummary.claimableCount > 0 && (
                <span className="num rounded-full bg-rose-600 px-1.5 py-px text-[9.5px] font-extrabold text-white">
                  {questSummary.claimableCount} siap klaim
                </span>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] font-semibold text-blue-100/80">
              <span className="inline-flex items-center gap-1">
                <Users className="h-3 w-3 text-[#f7ca14]" />
                <span className="num">{participantsCount}</span> peserta
              </span>
              <span>·</span>
              <span className="num text-[#f7ca14]">{questSummary.rankInfo.xp} XP</span>
              <span className="hidden sm:inline">·</span>
              <span className="hidden truncate sm:inline">{questSummary.rankInfo.title}</span>
            </div>
          </div>
        </div>
        <span className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-white/10 px-3 text-[11px] font-extrabold text-[#f7ca14] transition-colors group-hover:bg-[#f7ca14] group-hover:text-[#022638]">
          <span>Buka</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </button>

      {/* Success strip right after activating driver mode */}
      {justActivatedDriver && isDriverApproved && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/85 px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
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

      {/* 3. Calm Segmented Tab Navigation (replaces crowded 2-column wall!) */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-2xs">
        <SlidingSegmented
          options={tabOptions}
          value={section}
          onChange={setSection}
          ariaLabel="Bagian Profil"
          tone="navy"
          size="lg"
          rounded="xl"
        />
      </div>

      {/* TAB 1: AKUN */}
      {section === 'akun' && (
        <div className="anim-fade space-y-4">
          <form
            onSubmit={handleSaveProfile}
            className="surface-card space-y-4 rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[#022638]">Data Akun</h3>
                <p className="text-xs text-slate-500">Digunakan saat memesan &amp; komunikasi order.</p>
              </div>
              {waValid ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10.5px] font-bold text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" /> WA siap
                </span>
              ) : (
                <span className="rounded-full bg-[#fff6cf] px-2.5 py-1 text-[10.5px] font-bold text-[#755800]">
                  WA wajib diisi
                </span>
              )}
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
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
                    Terdeteksi: <span className="num">+{waCheck.normalized}</span>
                  </span>
                ) : (
                  <span className="block text-[10px] font-semibold text-[#755800]">
                    {phone ? waCheck.error : 'Contoh: 081234567890'}
                  </span>
                )}
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#333333]">Jam aktif / catatan singkat</span>
              <input
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Contoh: Aktif Sekaran–Kampus 07.00–21.00"
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-[#0a3566]"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="anim-press h-10 rounded-xl bg-[#0a3566] px-5 text-sm font-extrabold text-white hover:bg-[#022638] disabled:opacity-60"
              >
                {saving ? 'Menyimpan...' : 'Simpan profil'}
              </button>
              {!isDriverApproved && (
                <button
                  type="button"
                  onClick={() => setSection('driver')}
                  className="inline-flex h-10 items-center gap-1 rounded-xl px-3 text-xs font-extrabold text-[#0a3566] hover:bg-[#eef3f8]"
                >
                  <Bike className="h-3.5 w-3.5" />
                  <span>Mau jadi driver?</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </form>

          <div ref={savedPlacesRef}>
            <SavedPlacesCard
              userId={profile.id}
              savedPlaces={savedPlaces}
              onChange={onSavedPlacesChange}
              onToast={onToast}
            />
          </div>
        </div>
      )}

      {/* TAB 2: DRIVER */}
      {section === 'driver' && (
        <div className="anim-fade space-y-4">
          {/* Compact Readiness Strip */}
          <div className="grid grid-cols-3 gap-2">
            {driverSteps.map((step) => (
              <button
                key={step.id}
                type="button"
                onClick={() => focusStep(step.id)}
                className={`anim-press rounded-2xl border px-3 py-2.5 text-center transition-colors ${
                  step.ok
                    ? 'border-emerald-200 bg-emerald-50/80 text-emerald-800 hover:bg-emerald-100/70'
                    : 'border-amber-200 bg-[#fffdf2] text-[#755800] hover:bg-[#fff6cf]'
                }`}
              >
                <div className="flex items-center justify-center gap-1.5 text-[11px] font-extrabold">
                  <span className={`h-1.5 w-1.5 rounded-full ${step.ok ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                  <span>{step.label}</span>
                </div>
                <span className="mt-0.5 block text-[10px] font-semibold opacity-75">
                  {step.ok ? 'Siap' : 'Lengkapi'}
                </span>
              </button>
            ))}
          </div>

          {/* Driver Setup Card */}
          <div className="surface-card space-y-4 rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[#022638]">Pengaturan Driver &amp; QRIS</h3>
                <p className="text-xs text-slate-500">
                  {isDriverApproved
                    ? 'Mode driver sudah aktif. Pastikan kendaraan & QRIS selalu terbaru.'
                    : 'Lengkapi 3 syarat di atas untuk langsung menerima order.'}
                </p>
              </div>
              {isDriverApproved && onGoDriver && (
                <button
                  type="button"
                  onClick={onGoDriver}
                  className="anim-press inline-flex h-8 items-center gap-1 rounded-xl bg-[#0a3566] px-3 text-[11px] font-extrabold text-[#f7ca14] hover:bg-[#022638]"
                >
                  <span>Panel Driver</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              )}
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#333333]">Info kendaraan</span>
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

            {/* Clean QRIS Dinamis Box */}
            <div
              ref={qrisBoxRef}
              className={`space-y-3 rounded-2xl border bg-[#f5f7fa] p-4 transition-shadow ${
                highlightedStep === 'qris'
                  ? 'border-[#0a3566] ring-4 ring-[#f7ca14]/45'
                  : 'border-[#0a3566]/12'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#022638]">
                  <QrCode className="h-4 w-4 text-[#0a3566]" /> QRIS Dinamis
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setQrisGuideOpen(true)}
                    className="anim-press inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-600 hover:bg-slate-50"
                  >
                    <HelpCircle className="h-3.5 w-3.5 text-[#0a3566]" />
                    <span>Panduan</span>
                  </button>
                  <label className="anim-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0a3566] px-3 text-[11px] font-extrabold text-white hover:bg-[#022638]">
                    <Upload className="h-3.5 w-3.5" />
                    {uploading ? 'Membaca...' : qrisUrl ? 'Ganti QRIS' : 'Upload QRIS'}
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

              {validDynamic ? (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Tervalidasi · {qrisValidation.merchantName}</span>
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
                    Foto QRIS lama belum terbaca otomatis. Upload ulang screenshot QRIS yang terang dan tidak terpotong.
                  </span>
                </div>
              ) : (
                <p className="text-[11px] leading-relaxed text-slate-500">
                  Upload screenshot QRIS statis (DANA/GoPay/OVO/ShopeePay/m-Banking) untuk otomatis diubah ke nominal pas.
                </p>
              )}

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
                      Lihat panduan upload QRIS
                    </button>
                  </div>
                </div>
              )}

              {qrisUrl && (
                <img
                  src={qrisUrl}
                  alt="QRIS Pribadi"
                  className="max-h-36 rounded-xl border border-slate-200 bg-white p-1 object-contain"
                />
              )}

              {/* Raw EMVCo textarea tucked behind clean toggle */}
              <div className="border-t border-slate-200/80 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRawQris((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-[#0a3566]"
                >
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${showRawQris ? 'rotate-180' : ''}`} />
                  <span>{showRawQris ? 'Sembunyikan kode teknis EMVCo' : 'Input manual / detail teknis EMVCo'}</span>
                </button>
                {showRawQris && (
                  <label className="mt-2 block space-y-1">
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
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveProfile}
                className="anim-press h-10 rounded-xl bg-[#0a3566] px-5 text-sm font-extrabold text-white hover:bg-[#022638] disabled:opacity-60"
              >
                {saving ? 'Menyimpan...' : 'Simpan'}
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
                    : `Lengkapi ${driverSteps.length - driverReadyCount} syarat`}
                </button>
              )}
            </div>
          </div>

          {/* Collapsible Badge Rekomendasi Admin (Opsional) */}
          <div className="overflow-hidden rounded-3xl border border-[#f7ca14]/75 bg-[#fffdf4]">
            <button
              type="button"
              onClick={() => setAdminCardOpen((v) => !v)}
              className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f7ca14]/25 text-[#9a7400]">
                  <Award className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="text-sm font-extrabold text-[#022638]">Badge Rekomendasi Admin</h3>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[9.5px] font-bold text-slate-500 border border-amber-200/70">
                      Opsional
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Tampil prioritas di daftar driver dengan verifikasi KTM privat.
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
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
                    ? 'Aktif'
                    : adminStatus === 'pending'
                      ? 'Review'
                      : adminStatus === 'rejected'
                        ? 'Ditolak'
                        : 'Ajukan'}
                </span>
                <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${adminCardOpen ? 'rotate-180' : ''}`} />
              </div>
            </button>

            {adminCardOpen && (
              <div className="anim-fade space-y-4 border-t border-amber-200/60 px-5 pb-5 pt-4">
                <div className="grid grid-cols-3 gap-2 text-center text-[10px] font-bold">
                  {[
                    { id: 'draft', label: '1. Data & KTM', active: true },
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
                    Selamat! Akunmu sudah memiliki badge emas <strong>Rekomendasi Admin</strong>.
                  </p>
                ) : (
                  <div className="space-y-3 text-xs">
                    {adminStatus === 'rejected' && (
                      <div className="flex items-start gap-2 rounded-xl bg-rose-50 p-3 font-semibold text-rose-700">
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                        <div className="space-y-0.5">
                          <p>Pengajuan sebelumnya ditolak. Pastikan WA aktif, kendaraan jelas, dan foto KTM terbaca.</p>
                          {profile.admin_verify_note && (
                            <p className="text-[11px] text-rose-800">
                              <strong>Alasan admin:</strong> {profile.admin_verify_note}
                            </p>
                          )}
                        </div>
                      </div>
                    )}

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
            )}
          </div>

          {/* Subtle verification legend */}
          <div className="grid gap-2 rounded-2xl border border-slate-200/70 bg-white/80 p-3.5 text-[11px] leading-relaxed text-slate-600 sm:grid-cols-2">
            <div className="flex items-start gap-2">
              <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0a3566]" />
              <span>
                <strong className="text-[#0a3566]">Terverifikasi UNNES</strong>{' '}
                {badges.isUnnesVerified ? '(Aktif)' : '— otomatis untuk @students.unnes.ac.id.'}
              </span>
            </div>
            <div className="flex items-start gap-2">
              <Award className="mt-0.5 h-4 w-4 shrink-0 text-[#b78900]" />
              <span>
                <strong className="text-[#022638]">Rekomendasi Admin</strong>{' '}
                {badges.isAdminRecommended ? '(Aktif)' : '— opsional untuk prioritas tampil.'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PENGATURAN */}
      {section === 'pengaturan' && (
        <div className="anim-fade space-y-4">
          <PushToggleButton userId={profile.id} onToast={onToast} />

          {/* Pengingat Email & WA */}
          <div className="flex items-center justify-between gap-3 rounded-3xl border border-slate-200/80 bg-white p-5">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${profile.reminder_opt_out ? 'bg-slate-100 text-slate-500' : 'bg-emerald-50 text-emerald-700'}`}>
                <BellOff className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-[#022638]">Pengingat Email &amp; WA</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {profile.reminder_opt_out
                    ? 'Nonaktif — tidak menerima pengingat otomatis.'
                    : 'Aktif — pengingat berkala jika lama belum memakai Nesstip.'}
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
              {profile.reminder_opt_out ? 'Aktifkan' : 'STOP'}
            </button>
          </div>

          {/* Grouped Clean List Rows: Bantuan & Info */}
          <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white">
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                Bantuan &amp; Informasi
              </h3>
            </div>
            <div className="divide-y divide-slate-100">
              {onOpenSupport && (
                <button
                  type="button"
                  onClick={onOpenSupport}
                  className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-[#fffdf4]"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-[#b78900]">
                      <Coffee className="h-4 w-4" />
                    </span>
                    <span>
                      <span className="block text-sm font-bold text-[#022638]">Dukung Nesstip</span>
                      <span className="block text-[11px] text-slate-500">Donasi sukarela biaya server &amp; perawatan.</span>
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
                </button>
              )}
              {onOpenPatchNotes && (
                <button
                  type="button"
                  onClick={onOpenPatchNotes}
                  className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-slate-50"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#fff6cf] text-[#755800]">
                      <ScrollText className="h-4 w-4" />
                    </span>
                    <span>
                      <span className="block text-sm font-bold text-[#022638]">Patch Notes</span>
                      <span className="block text-[11px] text-slate-500">Catatan pembaruan fitur &amp; perbaikan.</span>
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
                </button>
              )}
              {onOpenQna && (
                <button
                  type="button"
                  onClick={onOpenQna}
                  className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-slate-50"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#eef3f8] text-[#0a3566]">
                      <BookOpen className="h-4 w-4" />
                    </span>
                    <span>
                      <span className="block text-sm font-bold text-[#022638]">QnA &amp; Tutorial</span>
                      <span className="block text-[11px] text-slate-500">Panduan pesan, bayar QRIS, dan mode driver.</span>
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
                </button>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <span className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <MessageCircle className="h-4 w-4" />
                  </span>
                  <span>
                    <span className="block text-sm font-bold text-[#022638]">Chat CS WhatsApp</span>
                    <span className="num block text-[11px] text-slate-500">{CS_WA_PHONE}</span>
                  </span>
                </span>
                <CsSupportButton label="Hubungi CS" />
              </div>
            </div>
          </div>
        </div>
      )}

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
        onNavigateAction={handleQuestNavigate}
        onToast={onToast}
      />
    </div>
  );
}
