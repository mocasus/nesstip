import { useState } from 'react';
import { Bookmark, Building2, Home, MapPin, Plus, Trash2, Utensils } from 'lucide-react';
import { deleteSavedPlace, savePlace } from '../lib/nesstipApi';

const KIND_META = {
  home: { label: 'Kos', icon: Home, cls: 'bg-[#e9eff6] text-[#0a3566]' },
  campus: { label: 'Kampus', icon: Building2, cls: 'bg-[#fff6cf] text-[#755800]' },
  food: { label: 'Makan', icon: Utensils, cls: 'bg-emerald-50 text-emerald-700' },
  other: { label: 'Lain', icon: MapPin, cls: 'bg-slate-100 text-slate-700' }
};

export function SavedPlacesCard({ userId, savedPlaces = [], onChange, onToast }) {
  const [label, setLabel] = useState('');
  const [address, setAddress] = useState('');
  const [kind, setKind] = useState('home');
  const [saving, setSaving] = useState(false);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!label.trim() || !address.trim()) {
      onToast?.('Isi nama singkat & alamat lengkap dulu.', 'warning');
      return;
    }
    setSaving(true);
    try {
      const saved = await savePlace(userId, { label, address, kind });
      onChange?.((prev) => [saved, ...prev.filter((p) => p.id !== saved.id && p.label.toLowerCase() !== saved.label.toLowerCase())]);
      setLabel('');
      setAddress('');
      onToast?.(`Alamat "${saved.label}" disimpan!`, 'success');
    } catch (err) {
      onToast?.(err?.message || 'Gagal menyimpan alamat.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (place) => {
    onChange?.((prev) => prev.filter((p) => p.id !== place.id));
    await deleteSavedPlace(userId, place.id);
    onToast?.(`Alamat "${place.label}" dihapus.`, 'info');
  };

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e9eff6] text-[#0a3566]">
            <Bookmark className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-extrabold text-[#022638]">Alamat tersimpan</h3>
            <p className="text-xs text-slate-500">Pilih 1 tap saat pesan Anjem atau Jastip.</p>
          </div>
        </div>
        <span className="num rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
          {savedPlaces.length} lokasi
        </span>
      </div>

      <form onSubmit={handleAdd} className="space-y-2.5 rounded-2xl border border-slate-200 bg-[#f8fafc] p-3.5">
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(KIND_META).map(([k, meta]) => {
            const Icon = meta.icon;
            return (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className={`anim-press inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                  kind === k ? 'bg-[#0a3566] text-[#f7ca14]' : 'border border-slate-200 bg-white text-slate-600'
                }`}
              >
                <Icon className="h-3 w-3" /> {meta.label}
              </button>
            );
          })}
        </div>
        <div className="grid gap-2 sm:grid-cols-[0.85fr_1.5fr_auto]">
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={40}
            placeholder="Nama (cth: Kos, FMIPA)"
            className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs outline-none focus:border-[#0a3566]"
          />
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            maxLength={180}
            placeholder="Alamat / patokan (cth: Gg. Mangga No. 12)"
            className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs outline-none focus:border-[#0a3566]"
          />
          <button
            type="submit"
            disabled={saving}
            className="anim-press inline-flex h-10 items-center justify-center gap-1 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" /> {saving ? '...' : 'Simpan'}
          </button>
        </div>
      </form>

      {savedPlaces.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 py-5 text-center text-xs text-slate-400">
          Belum ada alamat tersimpan. Tambahkan kos, fakultas, atau tempat makan favoritmu.
        </p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {savedPlaces.map((p) => {
            const meta = KIND_META[p.kind] || KIND_META.other;
            const Icon = meta.icon;
            return (
              <div
                key={p.id}
                className="flex min-w-0 items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${meta.cls}`}>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-extrabold text-[#022638]">{p.label}</div>
                    <div className="truncate text-[11px] text-slate-500">{p.address}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(p)}
                  aria-label={`Hapus ${p.label}`}
                  className="anim-press flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
