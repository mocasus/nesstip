import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Heart,
  ImagePlus,
  MessageSquareHeart,
  Send,
  ShieldCheck,
  X
} from 'lucide-react';
import { fmtDateRelative } from '../data/unnes';
import {
  createMenfess,
  fetchMenfess,
  fetchWaChannelUrl,
  formatBytes,
  likeMenfess,
  uploadMenfessImage
} from '../lib/nesstipApi';
import { supabase } from '../lib/supabase';

const CATEGORIES = ['Curhat', 'Tanya', 'Cari', 'Info/Jastip', 'Crush', 'Random'];

const CATEGORY_STYLE = {
  Curhat: 'bg-[#e9eff6] text-[#0a3566]',
  Tanya: 'bg-sky-50 text-sky-800',
  Cari: 'bg-emerald-50 text-emerald-800',
  'Info/Jastip': 'bg-[#fff6cf] text-[#755800]',
  Crush: 'bg-rose-50 text-rose-700',
  Random: 'bg-slate-100 text-slate-700'
};

export function formatMenfessForWa(item) {
  const baseUrl = 'https://nesstip.my.id/menfess';
  const lines = [
    `*#UNNESFESS · ${item.category}*`,
    `${item.trigger_tag || 'unnes!'}`,
    '',
    item.body,
    '',
    `Kirim menfess anonim: ${baseUrl}`
  ];
  return lines.join('\n');
}

export function MenfessPanel({ standalone = false, onBack, onToast }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterCat, setFilterCat] = useState('Semua');
  const [category, setCategory] = useState('Curhat');
  const [body, setBody] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [sending, setSending] = useState(false);
  const [waChannelUrl, setWaChannelUrl] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [lightboxUrl, setLightboxUrl] = useState('');
  const [likedIds, setLikedIds] = useState(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem('nesstip_liked_fess') || '[]'));
    } catch {
      return new Set();
    }
  });
  const [cooldownSec, setCooldownSec] = useState(() => {
    try {
      const until = Number(localStorage.getItem('nesstip_fess_cooldown_until') || 0);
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

  useEffect(() => {
    let mounted = true;
    Promise.all([fetchMenfess(), fetchWaChannelUrl()])
      .then(([list, waUrl]) => {
        if (!mounted) return;
        setItems(list);
        setWaChannelUrl(waUrl);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    if (!supabase) return undefined;
    const ch = supabase
      .channel('nesstip-menfess-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'menfess' }, (payload) => {
        if (payload.eventType === 'DELETE' && payload.old?.id) {
          setItems((prev) => prev.filter((m) => m.id !== payload.old.id));
          return;
        }
        const row = payload.new;
        if (!row?.id) return;
        if (row.status !== 'approved') {
          setItems((prev) => prev.filter((m) => m.id !== row.id));
          return;
        }
        setItems((prev) => {
          const exists = prev.some((m) => m.id === row.id);
          return exists ? prev.map((m) => (m.id === row.id ? row : m)) : [row, ...prev];
        });
      })
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(ch);
    };
  }, []);

  const filtered = useMemo(
    () => (filterCat === 'Semua' ? items : items.filter((m) => m.category === filterCat)),
    [items, filterCat]
  );

  const handleSelectImage = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = () => setImagePreview(String(reader.result || ''));
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (cooldownSec > 0) return;
    const text = body.trim();
    if (text.length < 5) {
      onToast?.('Tulis pesan minimal 5 karakter.', 'warning');
      return;
    }
    setSending(true);
    try {
      let imageUrl = '';
      let compressNote = '';
      if (imageFile) {
        const up = await uploadMenfessImage(imageFile);
        imageUrl = up.url;
        if (up.originalSize > 0 && up.compressedSize > 0) {
          compressNote = ` (foto dikompres ${formatBytes(up.originalSize)} → ${formatBytes(up.compressedSize)})`;
        }
      }
      const created = await createMenfess({
        category,
        trigger_tag: 'unnes!',
        body: text,
        image_url: imageUrl
      });
      setItems((prev) => [created, ...prev.filter((m) => m.id !== created.id)]);
      setBody('');
      setImageFile(null);
      setImagePreview('');
      const until = Date.now() + 25_000;
      try {
        localStorage.setItem('nesstip_fess_cooldown_until', String(until));
      } catch {
        // ignore storage errors
      }
      setCooldownSec(25);
      onToast?.(`Menfess anonim terkirim!${compressNote}`, 'success');
    } catch (err) {
      onToast?.(err?.message || 'Gagal mengirim menfess. Jalankan migrate_v7_menfess.sql dulu.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleLike = async (item) => {
    if (likedIds.has(item.id)) return;
    const nextLiked = new Set(likedIds);
    nextLiked.add(item.id);
    setLikedIds(nextLiked);
    try {
      localStorage.setItem('nesstip_liked_fess', JSON.stringify([...nextLiked].slice(-200)));
    } catch {
      // ignore storage errors
    }
    setItems((prev) =>
      prev.map((m) => (m.id === item.id ? { ...m, likes_count: (Number(m.likes_count) || 0) + 1 } : m))
    );
    const updatedLikes = await likeMenfess(item.id);
    if (updatedLikes > 0) {
      setItems((prev) => prev.map((m) => (m.id === item.id ? { ...m, likes_count: updatedLikes } : m)));
    }
  };

  const handleCopyWa = async (item) => {
    const text = formatMenfessForWa(item);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(''), 1800);
      onToast?.('Format Saluran WA disalin — siap tempel!', 'success');
    } catch {
      onToast?.('Gagal menyalin otomatis. Pilih teks manual.', 'warning');
    }
  };

  const content = (
    <div className="anim-dialog mx-auto max-w-3xl space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#0a3566]/15 bg-white p-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0a3566] text-[#f7ca14]">
              <MessageSquareHeart className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg font-extrabold text-[#022638]">Menfess Anonim UNNES</h1>
              <p className="text-xs text-slate-500">100% tanpa identitas — aman &amp; terhubung ke Saluran WA</p>
            </div>
          </div>
        </div>
        {waChannelUrl ? (
          <a
            href={waChannelUrl}
            target="_blank"
            rel="noreferrer"
            className="anim-press inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white hover:bg-emerald-700"
          >
            <ExternalLink className="h-3.5 w-3.5" /> Ikuti Saluran WA
          </a>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e9eff6] px-3 py-1.5 text-[11px] font-bold text-[#0a3566]">
            <ShieldCheck className="h-3.5 w-3.5" /> Mode Anonim Aktif
          </span>
        )}
      </div>

      {/* Anonymous Composer */}
      <form onSubmit={handleSubmit} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`anim-press rounded-full px-3 py-1 text-xs font-bold ${
                  active ? 'bg-[#0a3566] text-[#f7ca14]' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <textarea
          rows={3}
          maxLength={500}
          required
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="unnes! Tulis curhat, pertanyaan, cari partner, info kos, atau salam anonim di sini..."
          className="w-full rounded-xl border border-slate-300 bg-[#f8fafc] p-3.5 text-sm leading-relaxed outline-none focus:border-[#0a3566] focus:bg-white"
        />

        {imagePreview && (
          <div className="relative inline-block overflow-hidden rounded-xl border border-slate-200">
            <img src={imagePreview} alt="Pratinjau lampiran" className="max-h-40 object-contain" />
            <button
              type="button"
              onClick={() => { setImageFile(null); setImagePreview(''); }}
              aria-label="Hapus gambar"
              className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#022638]/85 text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex items-center gap-2">
            <label className="anim-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-[#0a3566] hover:bg-[#e9eff6]">
              <ImagePlus className="h-3.5 w-3.5" />
              <span>{imageFile ? 'Ganti foto' : 'Tambah foto'}</span>
              <input type="file" accept="image/*" hidden onChange={handleSelectImage} />
            </label>
            <span className="num text-[11px] font-medium text-slate-500">{body.length}/500</span>
          </div>

          <button
            type="submit"
            disabled={sending || cooldownSec > 0 || body.trim().length < 5}
            className="anim-press inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>
              {sending ? 'Mengirim...' : cooldownSec > 0 ? `Tunggu ${cooldownSec} dtk` : 'Kirim anonim'}
            </span>
          </button>
        </div>

        <p className="text-[11px] leading-relaxed text-slate-500">
          Identitas, email, dan akunmu <strong>tidak pernah disimpan</strong> di tabel menfess. Demi keselamatan bersama, jangan cantumkan nama lengkap, nomor HP, atau alamat pribadi orang lain.
        </p>
      </form>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        {['Semua', ...CATEGORIES].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilterCat(cat)}
            className={`anim-press rounded-full px-3 py-1 text-xs font-bold ${
              filterCat === cat
                ? 'bg-[#022638] text-[#f7ca14]'
                : 'border border-slate-200 bg-white text-slate-600 hover:border-[#0a3566]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Live Feed */}
      {loading ? (
        <p className="py-10 text-center text-xs font-semibold text-slate-500">Memuat menfess...</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          Belum ada menfess di kategori ini. Jadilah yang pertama mengirim secara anonim!
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const liked = likedIds.has(item.id);
            const copied = copiedId === item.id;
            return (
              <article key={item.id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${CATEGORY_STYLE[item.category] || CATEGORY_STYLE.Random}`}>
                      {item.category}
                    </span>
                    <span className="text-[11px] font-bold text-[#0a3566]">Anonim</span>
                  </div>
                  <span className="text-[11px] text-slate-500">{fmtDateRelative(item.created_at)}</span>
                </div>

                <p className="whitespace-pre-line text-sm leading-relaxed text-[#022638]">{item.body}</p>

                {item.image_url && (
                  <img
                    src={item.image_url}
                    alt="Lampiran menfess"
                    onClick={() => setLightboxUrl(item.image_url)}
                    className="max-h-72 w-full cursor-pointer rounded-xl border border-slate-100 bg-slate-50 object-contain"
                  />
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <button
                    type="button"
                    onClick={() => handleLike(item)}
                    className={`anim-press inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold ${
                      liked ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-600 hover:bg-rose-50 hover:text-rose-600'
                    }`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${liked ? 'fill-rose-500 text-rose-500' : ''}`} />
                    <span className="num">{item.likes_count || 0}</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopyWa(item)}
                      className="anim-press inline-flex h-8 items-center gap-1 rounded-full border border-slate-200 bg-white px-3 text-[11px] font-bold text-[#0a3566] hover:bg-[#e9eff6]"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copied ? 'Disalin' : 'Format WA'}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl('')}
          className="anim-fade fixed inset-0 z-[90] flex items-center justify-center bg-[#022638]/85 p-4 backdrop-blur-xs"
        >
          <img src={lightboxUrl} alt="Lampiran penuh" className="max-h-[85vh] max-w-full rounded-2xl object-contain" />
        </div>
      )}
    </div>
  );

  if (!standalone) return content;

  return (
    <div className="min-h-screen bg-[#f6f8fb] text-[#022638]">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <img src="/logo-unnes-emblem.png" alt="Logo UNNES" className="h-8 w-8 object-contain" />
            <span className="text-base font-extrabold text-[#022638]">Nesstip <span className="text-[#0a3566]">Menfess</span></span>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="anim-press inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-bold text-[#0a3566] hover:bg-[#e9eff6]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Beranda
          </button>
        </div>
      </header>
      <main className="px-4 py-6">{content}</main>
    </div>
  );
}
