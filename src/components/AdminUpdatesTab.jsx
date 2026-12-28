import { useEffect, useState } from 'react';
import { Bell, Coffee, Plus, Save, ScrollText, Send, Trash2 } from 'lucide-react';
import { fmtDateRelative } from '../data/unnes';
import {
  createInAppNotification,
  deleteInAppNotification,
  deletePatchNote,
  fetchNotifications,
  fetchOwnerDonationSettings,
  fetchPatchNotes,
  saveOwnerDonationSettings,
  savePatchNote
} from '../lib/nesstipApi';
import { isValidQrisPayload } from '../lib/qris';
import { PATCH_TYPE_META } from './PatchNotesModal';

export function AdminUpdatesTab({ profile, onRefreshGlobal, onToast }) {
  const [notes, setNotes] = useState([]);
  const [notifs, setNotifs] = useState([]);
  const [missingTable, setMissingTable] = useState(false);

  // Patch note composer
  const [version, setVersion] = useState('');
  const [pnTitle, setPnTitle] = useState('');
  const [pnSummary, setPnSummary] = useState('');
  const [pnItems, setPnItems] = useState([{ type: 'new', text: '' }]);
  const [alsoNotify, setAlsoNotify] = useState(true);
  const [pnBusy, setPnBusy] = useState(false);

  // Notification composer
  const [ntfCat, setNtfCat] = useState('info');
  const [ntfTitle, setNtfTitle] = useState('');
  const [ntfBody, setNtfBody] = useState('');
  const [ntfLinkTab, setNtfLinkTab] = useState('');
  const [ntfBusy, setNtfBusy] = useState(false);

  // Owner donation settings
  const [donPayload, setDonPayload] = useState('');
  const [donUrl, setDonUrl] = useState('');
  const [donSupportUrl, setDonSupportUrl] = useState('');
  const [donNote, setDonNote] = useState('');
  const [donSaving, setDonSaving] = useState(false);

  const loadAll = async () => {
    const [pRes, nRes, dRes] = await Promise.all([
      fetchPatchNotes(true),
      fetchNotifications(30),
      fetchOwnerDonationSettings()
    ]);
    setNotes(pRes.rows);
    setNotifs(nRes.rows);
    setMissingTable(pRes.missingTable || nRes.missingTable);
    if (dRes) {
      setDonPayload(dRes.qris_payload || '');
      setDonUrl(dRes.qris_url || '');
      setDonSupportUrl(dRes.support_url || '');
      setDonNote(dRes.note || '');
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handlePublishPatchNote = async (e) => {
    e.preventDefault();
    const cleanItems = pnItems.filter((it) => it.text.trim().length > 0);
    if (!version.trim() || !pnTitle.trim() || cleanItems.length === 0) {
      onToast?.('Isi versi, judul, dan minimal 1 item perubahan.', 'warning');
      return;
    }
    setPnBusy(true);
    try {
      const saved = await savePatchNote({
        version,
        title: pnTitle,
        summary: pnSummary,
        items: cleanItems,
        published: true,
        created_by: profile?.id
      });
      setNotes((prev) => [saved, ...prev.filter((x) => x.id !== saved.id)]);

      if (alsoNotify) {
        const ntf = await createInAppNotification({
          user_id: null,
          category: 'update',
          title: `Update ${saved.version} — ${saved.title}`,
          body: saved.summary || `${cleanItems.length} perubahan baru. Ketuk untuk melihat Patch Notes.`,
          link_tab: 'patch_notes',
          created_by: profile?.id
        });
        setNotifs((prev) => [ntf, ...prev]);
      }

      setVersion('');
      setPnTitle('');
      setPnSummary('');
      setPnItems([{ type: 'new', text: '' }]);
      onRefreshGlobal?.();
      onToast?.(`Patch note ${saved.version} dipublikasikan!`, 'success');
    } catch (err) {
      onToast?.(err?.message || 'Gagal menyimpan patch note. Pastikan migrate_v32 sudah dijalankan.', 'error');
    } finally {
      setPnBusy(false);
    }
  };

  const handleSendNotification = async (e) => {
    e.preventDefault();
    if (!ntfTitle.trim()) return;
    setNtfBusy(true);
    try {
      const ntf = await createInAppNotification({
        user_id: null,
        category: ntfCat,
        title: ntfTitle,
        body: ntfBody,
        link_tab: ntfLinkTab,
        created_by: profile?.id
      });
      setNotifs((prev) => [ntf, ...prev]);
      setNtfTitle('');
      setNtfBody('');
      setNtfLinkTab('');
      onRefreshGlobal?.();
      onToast?.('Notifikasi in-app dikirim ke seluruh pengguna!', 'success');
    } catch (err) {
      onToast?.(err?.message || 'Gagal mengirim notifikasi.', 'error');
    } finally {
      setNtfBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {missingTable && (
        <div className="rounded-2xl border border-amber-300 bg-[#fffdf2] px-4 py-3 text-xs font-semibold text-[#755800]">
          Tabel notifikasi &amp; patch notes belum aktif — jalankan{' '}
          <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[#022638]">
            supabase/migrate_v32_notifications_and_patchnotes.sql
          </code>{' '}
          di Supabase SQL Editor.
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Patch Notes Composer */}
        <form onSubmit={handlePublishPatchNote} className="h-fit space-y-3.5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 text-xs">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#022638]">
            <ScrollText className="h-4 w-4 text-[#0a3566]" />
            <span>Buat Patch Note Baru</span>
          </div>

          <div className="grid grid-cols-[110px_1fr] gap-2">
            <input
              required
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              placeholder="v3.2.1"
              className="num h-10 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-extrabold outline-none focus:border-[#0a3566] focus:bg-white"
            />
            <input
              required
              value={pnTitle}
              onChange={(e) => setPnTitle(e.target.value)}
              placeholder="Judul rilis singkat..."
              className="h-10 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold outline-none focus:border-[#0a3566] focus:bg-white"
            />
          </div>

          <textarea
            rows={2}
            value={pnSummary}
            onChange={(e) => setPnSummary(e.target.value)}
            placeholder="Ringkasan singkat perubahan (opsional)..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 text-xs outline-none focus:border-[#0a3566] focus:bg-white"
          />

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#022638]">Daftar perubahan</span>
              <button
                type="button"
                onClick={() => setPnItems((prev) => [...prev, { type: 'fixing', text: '' }])}
                className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#eef3f8] px-2 text-[11px] font-bold text-[#0a3566]"
              >
                <Plus className="h-3 w-3" /> Tambah baris
              </button>
            </div>
            {pnItems.map((item, idx) => (
              <div key={idx} className="flex gap-1.5">
                <select
                  value={item.type}
                  onChange={(e) =>
                    setPnItems((prev) => prev.map((it, i) => (i === idx ? { ...it, type: e.target.value } : it)))
                  }
                  className="h-9 w-24 shrink-0 rounded-xl border border-slate-300 bg-slate-50 px-2 text-[11px] font-bold outline-none focus:border-[#0a3566]"
                >
                  <option value="new">New</option>
                  <option value="fixing">Fixing</option>
                  <option value="adjust">Adjust</option>
                  <option value="remove">Remove</option>
                  <option value="security">Security</option>
                </select>
                <input
                  value={item.text}
                  onChange={(e) =>
                    setPnItems((prev) => prev.map((it, i) => (i === idx ? { ...it, text: e.target.value } : it)))
                  }
                  placeholder="Tulis perubahan..."
                  className="h-9 min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-2.5 text-xs outline-none focus:border-[#0a3566] focus:bg-white"
                />
                {pnItems.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setPnItems((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Hapus baris"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-[#022638]">
            <input
              type="checkbox"
              checked={alsoNotify}
              onChange={(e) => setAlsoNotify(e.target.checked)}
              className="h-4 w-4 accent-[#0a3566]"
            />
            Sekaligus kirim notifikasi in-app ke semua pengguna
          </label>

          <button
            type="submit"
            disabled={pnBusy}
            className="anim-press h-10 w-full rounded-xl bg-[#0a3566] text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638] disabled:opacity-60"
          >
            {pnBusy ? 'Mempublikasikan...' : 'Publikasikan Patch Note'}
          </button>
        </form>

        {/* Broadcast In-App Notification Composer */}
        <form onSubmit={handleSendNotification} className="h-fit space-y-3.5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 text-xs">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#022638]">
            <Bell className="h-4 w-4 text-[#0a3566]" />
            <span>Kirim Notifikasi Dalam Web</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={ntfCat}
              onChange={(e) => setNtfCat(e.target.value)}
              className="h-10 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold outline-none focus:border-[#0a3566]"
            >
              <option value="info">Info</option>
              <option value="update">Update</option>
              <option value="promo">Promo</option>
              <option value="alert">Penting</option>
            </select>
            <select
              value={ntfLinkTab}
              onChange={(e) => setNtfLinkTab(e.target.value)}
              className="h-10 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold outline-none focus:border-[#0a3566]"
            >
              <option value="">Tanpa link khusus</option>
              <option value="home">Buka Beranda</option>
              <option value="open_po">Buka Open PO</option>
              <option value="arisan">Buka Arisan</option>
              <option value="patch_notes">Buka Patch Notes</option>
              <option value="profile">Buka Profil</option>
            </select>
          </div>

          <input
            required
            value={ntfTitle}
            onChange={(e) => setNtfTitle(e.target.value)}
            placeholder="Judul notifikasi (muncul di lonceng semua user)..."
            className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold outline-none focus:border-[#0a3566] focus:bg-white"
          />

          <textarea
            rows={3}
            value={ntfBody}
            onChange={(e) => setNtfBody(e.target.value)}
            placeholder="Pesan singkat yang jelas..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 text-xs outline-none focus:border-[#0a3566] focus:bg-white"
          />

          <button
            type="submit"
            disabled={ntfBusy}
            className="anim-press inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            <Send className="h-3.5 w-3.5" />
            {ntfBusy ? 'Mengirim...' : 'Kirim ke semua pengguna'}
          </button>

          <p className="text-[11px] leading-relaxed text-slate-500">
            Notifikasi ini <strong>0 risiko blokir WA</strong> dan langsung tampil real-time di ikon lonceng seluruh pengguna yang membuka web Nesstip.
          </p>
        </form>
      </div>

      {/* Owner Donation Settings (quiet optional support modal) */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (donPayload.trim() && !isValidQrisPayload(donPayload.trim())) {
            onToast?.('Format QRIS payload tidak valid.', 'warning');
            return;
          }
          setDonSaving(true);
          try {
            await saveOwnerDonationSettings({
              qris_payload: donPayload,
              qris_url: donUrl,
              support_url: donSupportUrl,
              note: donNote
            });
            onToast?.('Pengaturan donasi owner berhasil disimpan!', 'success');
          } catch (err) {
            onToast?.(err?.message || 'Gagal menyimpan pengaturan donasi.', 'error');
          } finally {
            setDonSaving(false);
          }
        }}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#022638]">
            <Coffee className="h-4 w-4 text-[#b78900]" />
            <span>Donasi Owner (Sukarela · Biaya Server)</span>
          </div>
          {isValidQrisPayload(profile?.qris_payload || '') && (
            <button
              type="button"
              onClick={() => {
                setDonPayload(String(profile.qris_payload || '').trim());
                setDonUrl(String(profile.qris_url || '').trim());
                onToast?.('QRIS diambil dari Profil Admin — tekan Simpan untuk menerapkan.', 'info');
              }}
              className="h-7 rounded-lg border border-[#0a3566]/20 bg-[#eef3f8] px-2.5 text-[11px] font-bold text-[#0a3566] hover:bg-[#dce6f2]"
            >
              Pakai QRIS Profil Admin
            </button>
          )}
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="text-[10px] font-bold uppercase text-slate-500">Payload QRIS Dinamis (opsional)</span>
            <input
              value={donPayload}
              onChange={(e) => setDonPayload(e.target.value)}
              placeholder="000201010211..."
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-[11px] outline-none focus:border-[#0a3566] focus:bg-white"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[10px] font-bold uppercase text-slate-500">Link Saweria / Trakteer (opsional)</span>
            <input
              value={donSupportUrl}
              onChange={(e) => setDonSupportUrl(e.target.value)}
              placeholder="https://saweria.co/..."
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs outline-none focus:border-[#0a3566] focus:bg-white"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-[10px] font-bold uppercase text-slate-500">Pesan singkat donasi (opsional)</span>
          <input
            value={donNote}
            onChange={(e) => setDonNote(e.target.value.slice(0, 240))}
            placeholder="Nesstip gratis dipakai tanpa potongan 0% untuk driver. Dukunganmu membantu biaya server, domain & perawatan."
            className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs outline-none focus:border-[#0a3566] focus:bg-white"
          />
        </label>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={donSaving}
            className="anim-press inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638] disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            {donSaving ? 'Menyimpan...' : 'Simpan pengaturan donasi'}
          </button>
        </div>
      </form>

      {/* Existing Patch Notes & Notifications List */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-2.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
            Riwayat Patch Notes ({notes.length})
          </h3>
          {notes.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
              Belum ada patch note.
            </p>
          ) : (
            notes.map((n) => (
              <div key={n.id} className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="num rounded-full bg-[#0a3566] px-2 py-0.5 text-[10px] font-extrabold text-[#f7ca14]">
                      {n.version}
                    </span>
                    <span className="font-extrabold text-[#022638]">{n.title}</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deletePatchNote(n.id);
                      setNotes((prev) => prev.filter((x) => x.id !== n.id));
                      onRefreshGlobal?.();
                      onToast?.(`Patch note ${n.version} dihapus.`, 'info');
                    }}
                    aria-label="Hapus patch note"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(Array.isArray(n.items) ? n.items : []).map((it, idx) => {
                    const meta = PATCH_TYPE_META[it?.type] || PATCH_TYPE_META.adjust;
                    return (
                      <span key={idx} className={`rounded border px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${meta.cls}`}>
                        {meta.label}: {String(it?.text || '').slice(0, 32)}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="space-y-2.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
            Notifikasi Terkirim ({notifs.length})
          </h3>
          {notifs.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
              Belum ada notifikasi terkirim.
            </p>
          ) : (
            notifs.map((n) => (
              <div key={n.id} className="flex items-start justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 text-xs">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-[#eef3f8] px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-[#0a3566]">
                      {n.category}
                    </span>
                    <span className="truncate font-extrabold text-[#022638]">{n.title}</span>
                  </div>
                  {n.body && <p className="line-clamp-2 text-[11px] text-slate-600">{n.body}</p>}
                  <span className="text-[10px] text-slate-400">{fmtDateRelative(n.created_at)}</span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteInAppNotification(n.id);
                    setNotifs((prev) => prev.filter((x) => x.id !== n.id));
                    onRefreshGlobal?.();
                    onToast?.('Notifikasi dihapus.', 'info');
                  }}
                  aria-label="Hapus notifikasi"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
