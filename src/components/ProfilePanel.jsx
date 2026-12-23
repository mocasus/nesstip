import { useState } from 'react';
import { Bike, CheckCircle2, Clock, QrCode, Upload } from 'lucide-react';
import { uploadImage } from '../lib/nesstipApi';

export function ProfilePanel({ profile, onUpdateProfile, onToast }) {
  const [fullName, setFullName] = useState(profile.full_name || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [vehicle, setVehicle] = useState(profile.vehicle_info || '');
  const [bio, setBio] = useState(profile.bio || '');
  const [qrisUrl, setQrisUrl] = useState(profile.qris_url || '');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateProfile(profile.id, {
        full_name: fullName.trim() || profile.full_name,
        phone: phone.trim(),
        vehicle_info: vehicle.trim(),
        bio: bio.trim(),
        qris_url: qrisUrl
      });
      onToast?.('Profil berhasil disimpan.');
    } finally {
      setSaving(false);
    }
  };

  const handleApplyDriver = async () => {
    if (!phone.trim() || !vehicle.trim()) {
      onToast?.('Isi No. WhatsApp/HP dan Info Kendaraan dulu untuk daftar driver.');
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
        driver_status: 'pending'
      });
      onToast?.('Pendaftaran Driver/Jastiper terkirim! Menunggu persetujuan Admin.');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadQris = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImage('driver-qris', file, `qris-${profile.id}`);
      setQrisUrl(url);
      onToast?.('Foto QRIS siap disimpan.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5 animate-fade-up">
      <div className="rounded-3xl border border-stone-200 bg-white p-5 space-y-4">
        <div className="flex items-center gap-3.5">
          {profile.avatar_url ? (
            <img src={profile.avatar_url} alt="" className="h-14 w-14 rounded-2xl object-cover border border-stone-200" />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0f5c4d] text-xl font-extrabold text-white">
              {(profile.full_name || 'N').charAt(0).toUpperCase()}
            </div>
          )}
          <div>
            <h2 className="text-lg font-extrabold">{profile.full_name}</h2>
            <p className="text-xs text-stone-500">{profile.email}</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-stone-700">
                {profile.role}
              </span>
              {profile.driver_status === 'approved' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" /> Driver Terverifikasi
                </span>
              )}
              {profile.driver_status === 'pending' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                  <Clock className="h-3 w-3" /> Menunggu Approval Admin
                </span>
              )}
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-3 border-t border-stone-100 pt-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-stone-600">Nama Lengkap</span>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="h-10 w-full rounded-xl border border-stone-300 px-3 text-sm outline-none focus:border-[#0f5c4d]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-bold text-stone-600">No. HP / WhatsApp</span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="08xxxxxxxxxx"
                className="h-10 w-full rounded-xl border border-stone-300 px-3 text-sm outline-none focus:border-[#0f5c4d]"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-bold text-stone-600">Kendaraan (Untuk Driver/Jastiper)</span>
            <input
              value={vehicle}
              onChange={(e) => setVehicle(e.target.value)}
              placeholder="Contoh: Honda Beat Hitam · H 4821 AB"
              className="h-10 w-full rounded-xl border border-stone-300 px-3 text-sm outline-none focus:border-[#0f5c4d]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-bold text-stone-600">Bio / Jam Aktif</span>
            <input
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Contoh: Siap anjem & jastip Sekaran tiap 07.00–21.00"
              className="h-10 w-full rounded-xl border border-stone-300 px-3 text-sm outline-none focus:border-[#0f5c4d]"
            />
          </label>

          <div className="space-y-2 rounded-2xl border border-stone-200 bg-[#f6f7f4] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-700">
                <QrCode className="h-4 w-4 text-[#0f5c4d]" /> Foto QRIS Pribadi (Driver)
              </span>
              <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#0f5c4d] bg-white px-2.5 text-xs font-bold text-[#0f5c4d]">
                <Upload className="h-3.5 w-3.5" /> {uploading ? '...' : 'Upload'}
                <input type="file" accept="image/*" hidden disabled={uploading} onChange={handleUploadQris} />
              </label>
            </div>
            {qrisUrl && (
              <img src={qrisUrl} alt="QRIS Pribadi" className="max-h-40 rounded-xl border border-stone-200 bg-white object-contain" />
            )}
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="h-10 rounded-xl bg-[#0f5c4d] px-5 text-sm font-bold text-white hover:bg-[#0a463a]"
            >
              Simpan Profil
            </button>
            {profile.driver_status === 'none' || profile.driver_status === 'rejected' ? (
              <button
                type="button"
                disabled={saving}
                onClick={handleApplyDriver}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#e89d1e] px-5 text-sm font-bold text-white hover:bg-amber-600"
              >
                <Bike className="h-4 w-4" /> Daftar Jadi Driver / Jastiper
              </button>
            ) : null}
          </div>
        </form>
      </div>
    </div>
  );
}
