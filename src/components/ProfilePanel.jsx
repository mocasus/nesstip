import { useEffect, useState } from 'react';
import { Award, BadgeCheck, Bike, BookOpen, Camera, CheckCircle2, FileCheck2, QrCode, RotateCcw, ShieldAlert, Upload } from 'lucide-react';
import { CS_WA_PHONE, getDriverBadges, validateWaPhone } from '../data/unnes';
import {
  fetchGoogleAvatarFromSession,
  formatBytes,
  uploadAvatar,
  uploadImage,
  uploadPrivateKtm,
  verifyWaNumberOnline
} from '../lib/nesstipApi';
import { decodeQrisFromImageFile, isValidQrisPayload } from '../lib/qris';
import { CsSupportButton } from './CsSupportButton';
import { PushToggleButton } from './PushToggleButton';
import { SavedPlacesCard } from './SavedPlacesCard';
import { VerificationBadges } from './VerificationBadges';

export function ProfilePanel({ profile, savedPlaces = [], onSavedPlacesChange, onUpdateProfile, onOpenQna, onToast }) {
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

  const validDynamic = isValidQrisPayload(qrisPayload);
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
    if (!qrisUrl && !validDynamic) {
      onToast?.('Wajib upload QRIS valid terlebih dahulu sebelum mengaktifkan mode driver.');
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
        role: profile.role === 'admin' ? 'admin' : 'driver',
        driver_status: 'approved'
      });
      onToast?.('Mode driver aktif! Sekarang kamu bisa menerima order anjem & jastip.');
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
    try {
      const [url, decodedPayload] = await Promise.all([
        uploadImage('driver-qris', file, `qris-${profile.id}`),
        decodeQrisFromImageFile(file).catch(() => '')
      ]);
      const nextPayload = decodedPayload || '';
      setQrisUrl(url);
      if (nextPayload) {
        setQrisPayload(nextPayload);
      }
      // Langsung simpan ke Supabase agar otomatis aktif di Arisan & tersinkron di semua perangkat
      const patch = nextPayload
        ? { qris_url: url, qris_payload: nextPayload }
        : { qris_url: url };
      await onUpdateProfile(profile.id, patch);
      if (nextPayload) {
        onToast?.('QRIS terdeteksi & tersimpan otomatis ke akunmu (sinkron di semua perangkat).', 'success');
      } else {
        onToast?.('Gambar QRIS tersimpan otomatis (kode EMVCo tidak terbaca otomatis — bisa tempel manual jika ingin nominal terkunci).', 'info');
      }
    } catch (err) {
      onToast?.(err?.message || 'Gagal mengunggah atau menyimpan QRIS.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="anim-panel mx-auto max-w-6xl space-y-4 pb-8">
      {/* Compact Profile Hero + Readiness Strip */}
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

          {/* 3-Chip Account Readiness Indicator */}
          <div className="grid grid-cols-3 gap-2 sm:shrink-0">
            {[
              { ok: waValid, label: 'WhatsApp' },
              { ok: Boolean(vehicle.trim()), label: 'Kendaraan' },
              { ok: Boolean(qrisUrl || validDynamic), label: 'QRIS' }
            ].map((item) => (
              <div
                key={item.label}
                className={`rounded-xl border px-3 py-2 text-center text-[10px] font-extrabold ${
                  item.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-amber-200 bg-[#fffdf2] text-[#755800]'
                }`}
              >
                <div className="flex items-center justify-center gap-1">
                  <span className={`h-1.5 w-1.5 rounded-full ${item.ok ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                  <span>{item.label}</span>
                </div>
                <span className="mt-0.5 block text-[9px] font-bold opacity-80">
                  {item.ok ? 'Siap' : 'Lengkapi'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Spacious 2-Column Desktop Grid (less scrolling!) */}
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
                type="tel"
                inputMode="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/[^\d+\s-]/g, '').slice(0, 18))}
                placeholder="08xxxxxxxxxx"
                className={`num h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-[#0a3566] ${
                  phone && !waValid ? 'border-amber-400 bg-[#fffdf4]' : 'border-slate-300'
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
              value={vehicle}
              onChange={(e) => setVehicle(e.target.value)}
              placeholder="Contoh: Honda Beat Hitam · H 4821 AB"
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-[#0a3566]"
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

          <div className="space-y-2.5 rounded-2xl border border-[#0a3566]/15 bg-[#f5f7fa] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#022638]">
                <QrCode className="h-4 w-4 text-[#0a3566]" /> QRIS Dinamis Driver
              </span>
              <label className="anim-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#0a3566] bg-white px-2.5 text-xs font-bold text-[#0a3566]">
                <Upload className="h-3.5 w-3.5" /> {uploading ? 'Membaca QR...' : 'Upload foto QRIS'}
                <input type="file" accept="image/*" hidden disabled={uploading} onChange={handleUploadQris} />
              </label>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-600">
              Upload foto QRIS statis kamu (DANA/GoPay/OVO/m-Banking). Nesstip otomatis mengubahnya menjadi <strong>QRIS Dinamis sesuai total order</strong>.
            </p>
            {validDynamic && (
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 border border-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" /> QRIS Dinamis siap digunakan
              </div>
            )}
            {qrisUrl && (
              <img src={qrisUrl} alt="QRIS Pribadi" className="max-h-36 rounded-xl border border-slate-200 bg-white object-contain" />
            )}
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-slate-500">Kode EMVCo QRIS (otomatis terisi saat upload gambar)</span>
              <textarea
                rows={2}
                value={qrisPayload}
                onChange={(e) => setQrisPayload(e.target.value)}
                placeholder="000201010211..."
                className="w-full rounded-xl border border-slate-300 bg-white p-2 text-[11px] font-mono outline-none focus:border-[#0a3566]"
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
            {(profile.driver_status === 'none' || profile.driver_status === 'rejected' || profile.driver_status === 'pending') && (
              <button
                type="button"
                disabled={saving}
                onClick={handleApplyDriver}
                className="anim-press inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#f7ca14] px-5 text-sm font-extrabold text-[#022638] hover:bg-[#f8ce31]"
              >
                <Bike className="h-4 w-4" /> Aktifkan mode driver (wajib QRIS)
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-[#b78900]" />
            <h3 className="text-sm font-extrabold text-[#022638]">Pengajuan Badge Rekomendasi Admin</h3>
          </div>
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

      <PushToggleButton userId={profile.id} onToast={onToast} />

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
    </div>
  );
}
