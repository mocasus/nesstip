import { useState } from 'react';
import { Award, BadgeCheck, Bike, CheckCircle2, QrCode, Upload } from 'lucide-react';
import { getDriverBadges } from '../data/unnes';
import { uploadImage } from '../lib/nesstipApi';
import { decodeQrisFromImageFile, isValidQrisPayload } from '../lib/qris';
import { VerificationBadges } from './VerificationBadges';

export function ProfilePanel({ profile, onUpdateProfile, onToast }) {
  const [fullName, setFullName] = useState(profile.full_name || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [vehicle, setVehicle] = useState(profile.vehicle_info || '');
  const [bio, setBio] = useState(profile.bio || '');
  const [qrisUrl, setQrisUrl] = useState(profile.qris_url || '');
  const [qrisPayload, setQrisPayload] = useState(profile.qris_payload || '');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const validDynamic = isValidQrisPayload(qrisPayload);
  const badges = getDriverBadges(profile);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateProfile(profile.id, {
        full_name: fullName.trim() || profile.full_name,
        phone: phone.trim(),
        vehicle_info: vehicle.trim(),
        bio: bio.trim(),
        qris_url: qrisUrl,
        qris_payload: qrisPayload.trim()
      });
      onToast?.('Profil disimpan.');
    } finally {
      setSaving(false);
    }
  };

  const handleApplyDriver = async () => {
    if (!phone.trim() || !vehicle.trim()) {
      onToast?.('Isi No. WhatsApp dan kendaraan dulu untuk daftar driver.');
      return;
    }
    setSaving(true);
    try {
      await onUpdateProfile(profile.id, {
        full_name: fullName.trim() || profile.full_name,
        phone: phone.trim(),
        vehicle_info: vehicle.trim(),
        bio: bio.trim(),
        qris_url: qrisUrl,
        qris_payload: qrisPayload.trim(),
        driver_status: 'pending'
      });
      onToast?.('Pendaftaran driver terkirim. Menunggu persetujuan admin.');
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
      setQrisUrl(url);
      if (decodedPayload) {
        setQrisPayload(decodedPayload);
        onToast?.('QRIS terdeteksi otomatis! Siap dipakai sebagai QRIS Dinamis.');
      } else {
        onToast?.('Gambar QRIS terunggah (kode EMVCo tidak terbaca otomatis — bisa tempel manual).');
      }
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="anim-dialog mx-auto max-w-2xl space-y-5">
      <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-3.5">
          {profile.avatar_url ? (
            <img src={profile.avatar_url} alt="" className="h-14 w-14 rounded-2xl border border-slate-200 object-cover" />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0a3566] text-xl font-extrabold text-[#f7ca14]">
              {(profile.full_name || 'N').charAt(0).toUpperCase()}
            </div>
          )}
          <div>
            <h2 className="text-lg font-extrabold text-[#022638]">{profile.full_name}</h2>
            <p className="text-xs text-slate-500">{profile.email}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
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
            <VerificationBadges profile={profile} compact className="mt-2" />
          </div>
        </div>

        {/* 2-Tier Verification Info */}
        <div className="grid gap-2.5 rounded-2xl border border-[#0a3566]/10 bg-[#f5f7fa] p-3.5 sm:grid-cols-2">
          <div className="flex items-start gap-2">
            <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0a3566]" />
            <div className="text-[11px] leading-relaxed text-[#333333]">
              <strong className="text-[#0a3566]">Terverifikasi UNNES</strong>{' '}
              {badges.isUnnesVerified
                ? '(Aktif) — Email kampus terverifikasi, sudah cukup untuk ambil order.'
                : '— Login pakai @students.unnes.ac.id agar otomatis jadi driver tanpa approval.'}
            </div>
          </div>
          <div className="flex items-start gap-2">
            <Award className="mt-0.5 h-4 w-4 shrink-0 text-[#b78900]" />
            <div className="text-[11px] leading-relaxed text-[#333333]">
              <strong className="text-[#022638]">Rekomendasi Admin</strong>{' '}
              {badges.isAdminRecommended
                ? '(Aktif) — Akunmu masuk prioritas driver pilihan admin.'
                : '— Badge lanjutan opsional yang diberikan langsung oleh admin Nesstip.'}
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-3 border-t border-slate-100 pt-4">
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
              <span className="text-xs font-bold text-[#333333]">No. HP / WhatsApp</span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="08xxxxxxxxxx"
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-[#0a3566]"
              />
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
            {(profile.driver_status === 'none' || profile.driver_status === 'rejected') && (
              <button
                type="button"
                disabled={saving}
                onClick={handleApplyDriver}
                className="anim-press inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#f7ca14] px-5 text-sm font-extrabold text-[#022638] hover:bg-[#f8ce31]"
              >
                <Bike className="h-4 w-4" /> Daftar driver / jastiper
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
