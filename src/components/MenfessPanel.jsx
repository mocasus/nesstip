import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Heart,
  ImagePlus,
  MessageCircle,
  MessageSquareHeart,
  Send,
  ShieldCheck,
  X
} from 'lucide-react';
import { getInlineSearchTheme, readCachedLoadingSettings } from '../data/loadingThemes';
import { fmtDateRelative } from '../data/unnes';
import { LdrsLoader } from './LoadingScreen';
import { trackEvent } from '../lib/analytics';
import {
  createMenfess,
  createMenfessReply,
  fetchMenfess,
  fetchMenfessReplies,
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

export function getMenfessReplyUrl(id) {
  return `https://nesstip.my.id/menfess?id=${encodeURIComponent(id)}`;
}

export function formatMenfessForWa(item) {
  return [
    `*#UNNESFESS · ${item.category}* — ${item.trigger_tag || 'unnes!'}`,
    String(item.body || '').trim(),
    `Balas: ${getMenfessReplyUrl(item.id)}`
  ].join('\n');
}

export function MenfessPanel({ standalone = false, onBack, onToast }) {
  const focusedId = useMemo(() => {
    try {
      return new URLSearchParams(window.location.search).get('id') || '';
    } catch {
      return '';
    }
  }, []);

  const [items, setItems] = useState([]);
  const [repliesByPost, setRepliesByPost] = useState({});
  const [openRepliesId, setOpenRepliesId] = useState(focusedId);
  const [replyDrafts, setReplyDrafts] = useState({});
  const [replyBusyId, setReplyBusyId] = useState('');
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
      .then(async ([list, waUrl]) => {
        if (!mounted) return;
        setItems(list);
        setWaChannelUrl(waUrl);
        if (list.length > 0) {
          const allReplies = await fetchMenfessReplies(list.map((m) => m.id)).catch(() => []);
          if (!mounted) return;
          const map = {};
          for (const r of allReplies) {
            if (!map[r.menfess_id]) map[r.menfess_id] = [];
            map[r.menfess_id].push(r);
          }
          setRepliesByPost(map);
        }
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
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'menfess_replies' }, (payload) => {
        const rep = payload.new;
        if (!rep?.id || !rep?.menfess_id) return;
        setRepliesByPost((prev) => {
          const cur = prev[rep.menfess_id] || [];
          if (cur.some((x) => x.id === rep.id)) return prev;
          return { ...prev, [rep.menfess_id]: [...cur, rep] };
        });
      })
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(ch);
    };
  }, []);

  // Scroll smoothly to focused menfess from WA Channel link
  useEffect(() => {
    if (!focusedId || loading) return;
    const el = document.getElementById(`fess-${focusedId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [focusedId, loading, items.length]);

  const filtered = useMemo(() => {
    const base = filterCat === 'Semua' ? items : items.filter((m) => m.category === filterCat);
    if (!focusedId) return base;
    const pinned = items.find((m) => m.id === focusedId);
    if (!pinned) return base;
    return [pinned, ...base.filter((m) => m.id !== focusedId)];
  }, [items, filterCat, focusedId]);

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
      trackEvent('menfess_sent', { category, has_image: Boolean(imageUrl) });
      if (created?.status === 'approved') {
        setItems((prev) => [created, ...prev.filter((m) => m.id !== created.id)]);
      }
      setBody('');
      setImageFile(null);
      setImagePreview('');
      const until = Date.now() + 60_000;
      try {
        localStorage.setItem('nesstip_fess_cooldown_until', String(until));
      } catch {
        // ignore storage errors
      }
      setCooldownSec(60);
      onToast?.(
        created?.status === 'pending'
          ? `Menfess terkirim dan sedang dicek otomatis sebelum tayang.${compressNote}`
          : `Menfess anonim langsung tayang! Jeda 60 dtk sebelum kirim lagi.${compressNote}`,
        'success'
      );
    } catch (err) {
      const waitMatch = String(err?.message || '').match(/tunggu\s+(\d+)\s*detik/i);
      if (waitMatch) {
        const secs = Math.min(300, Math.max(1, Number(waitMatch[1]) || 60));
        setCooldownSec(secs);
        try {
          localStorage.setItem('nesstip_fess_cooldown_until', String(Date.now() + secs * 1000));
        } catch {
          // ignore
        }
      }
      onToast?.(err?.message || 'Gagal mengirim menfess.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleReplySubmit = async (e, postId) => {
    e.preventDefault();
    const draft = String(replyDrafts[postId] || '').trim();
    if (draft.length < 2) return;
    setReplyBusyId(postId);
    try {
      const created = await createMenfessReply({ menfessId: postId, body: draft });
      setRepliesByPost((prev) => {
        const cur = prev[postId] || [];
        if (cur.some((r) => r.id === created.id)) return prev;
        return { ...prev, [postId]: [...cur, created] };
      });
      setReplyDrafts((prev) => ({ ...prev, [postId]: '' }));
      onToast?.('Balasan anonim terkirim!', 'success');
    } catch (err) {
      onToast?.(err?.message || 'Gagal mengirim balasan. Jalankan migrate_v7_menfess.sql terbaru.', 'error');
    } finally {
      setReplyBusyId('');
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
      onToast?.('Format Saluran WA + link balas anonim disalin!', 'success');
    } catch {
      onToast?.('Gagal menyalin otomatis. Pilih teks manual.', 'warning');
    }
  };

  const content = (
    <div className="anim-dialog mx-auto max-w-3xl space-y-5">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0a3566] text-[#f7ca14]">
            <MessageSquareHeart className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-lg font-extrabold tracking-tight text-[#022638] sm:text-xl">
              Menfess Anonim UNNES
            </h1>
            <p className="text-xs text-slate-500">
              100% tanpa identitas — terkirim &amp; bisa dibalas otomatis dari Saluran WA
            </p>
          </div>
        </div>
        {waChannelUrl ? (
          <a
            href={waChannelUrl}
            target="_blank"
            rel="noreferrer"
            className="anim-press inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white hover:bg-emerald-700"
          >
            <ExternalLink className="h-3.5 w-3.5" /> Ikuti Saluran WA
          </a>
        ) : (
          <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full bg-[#e9eff6] px-3 py-1.5 text-[11px] font-bold text-[#0a3566] sm:self-auto">
            <ShieldCheck className="h-3.5 w-3.5" /> Mode Anonim Aktif
          </span>
        )}
      </div>

      {/* Anonymous Composer */}
      <form onSubmit={handleSubmit} className="space-y-3.5 rounded-3xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-[#022638]">Pilih kategori</span>
          <span className="num text-[11px] font-semibold text-slate-400">{body.length}/500</span>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`anim-press shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold ${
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
          className="w-full rounded-2xl border border-slate-200 bg-[#f8fafc] p-3.5 text-sm leading-relaxed outline-none transition-colors focus:border-[#0a3566] focus:bg-white"
        />

        {imagePreview && (
          <div className="relative inline-block overflow-hidden rounded-2xl border border-slate-200">
            <img src={imagePreview} alt="Pratinjau lampiran" className="max-h-44 object-contain" />
            <button
              type="button"
              onClick={() => { setImageFile(null); setImagePreview(''); }}
              aria-label="Hapus gambar"
              className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#022638]/85 text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-3">
          <label className="anim-press inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-bold text-[#0a3566] hover:bg-[#e9eff6]">
            <ImagePlus className="h-4 w-4" />
            <span>{imageFile ? 'Ganti foto' : 'Tambah foto'}</span>
            <input type="file" accept="image/*" hidden onChange={handleSelectImage} />
          </label>

          <button
            type="submit"
            disabled={sending || cooldownSec > 0 || body.trim().length < 5}
            className="anim-press inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0a3566] px-5 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>
              {sending ? 'Mengirim...' : cooldownSec > 0 ? `Tunggu ${cooldownSec} dtk` : 'Kirim anonim'}
            </span>
          </button>
        </div>

        <p className="text-[11px] leading-relaxed text-slate-500">
          Identitas, email, dan akunmu <strong>tidak pernah ditampilkan</strong>. Menfess langsung tayang dengan jeda <strong>60 detik</strong> (maks 2 per 5 menit) agar feed bebas spam.
        </p>
      </form>

      {/* Filter Pills */}
      <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
        {['Semua', ...CATEGORIES].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilterCat(cat)}
            className={`anim-press shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold ${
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
      {loading ? (() => {
        const t = readCachedLoadingSettings().theme;
        const st = getInlineSearchTheme(t);
        return (
          <div className="flex flex-col items-center justify-center gap-2.5 py-10">
            <LdrsLoader
              themeId={t}
              size={t === 'emerald-speed' ? 42 : t === 'neo-brutal' ? 22 : 28}
              color={st.fallbackColor || st.loaderColor}
            />
            <p className="text-xs font-semibold text-slate-500">Memuat menfess...</p>
          </div>
        );
      })() : filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          Belum ada menfess di kategori ini. Jadilah yang pertama mengirim secara anonim!
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((item) => {
            const liked = likedIds.has(item.id);
            const copied = copiedId === item.id;
            const replies = repliesByPost[item.id] || [];
            const repliesOpen = openRepliesId === item.id;
            const isFocused = focusedId === item.id;

            return (
              <article
                id={`fess-${item.id}`}
                key={item.id}
                className={`space-y-3.5 rounded-3xl border bg-white p-4 sm:p-5 ${
                  isFocused ? 'border-[#f7ca14] ring-2 ring-[#f7ca14]/35' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#e9eff6] text-[11px] font-extrabold text-[#0a3566]">
                      A
                    </span>
                    <span className="text-xs font-extrabold text-[#022638]">Anonim</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${CATEGORY_STYLE[item.category] || CATEGORY_STYLE.Random}`}>
                      {item.category}
                    </span>
                    {isFocused && (
                      <span className="rounded-full bg-[#f7ca14] px-2 py-0.5 text-[10px] font-extrabold text-[#022638]">
                        Dari WA
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-500">{fmtDateRelative(item.created_at)}</span>
                </div>

                <p className="whitespace-pre-line text-[15px] leading-relaxed text-[#022638]">{item.body}</p>

                {item.image_url && (
                  <img
                    src={item.image_url}
                    alt="Lampiran menfess"
                    onClick={() => setLightboxUrl(item.image_url)}
                    className="max-h-72 w-full cursor-pointer rounded-2xl border border-slate-100 bg-slate-50 object-contain"
                  />
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-2">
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

                    <button
                      type="button"
                      onClick={() => setOpenRepliesId(repliesOpen ? '' : item.id)}
                      className={`anim-press inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold ${
                        repliesOpen ? 'bg-[#0a3566] text-white' : 'bg-slate-100 text-slate-700 hover:bg-[#e9eff6]'
                      }`}
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span className="num">{replies.length}</span>
                      <span>Balas</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopyWa(item)}
                    className="anim-press inline-flex h-8 items-center gap-1 rounded-full border border-slate-200 bg-white px-3 text-[11px] font-bold text-[#0a3566] hover:bg-[#e9eff6]"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? 'Disalin' : 'Salin link'}</span>
                  </button>
                </div>

                {/* Anonymous Threaded Replies */}
                {repliesOpen && (
                  <div className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-[#f8fafc] p-3.5">
                    {replies.length === 0 ? (
                      <p className="text-[11px] text-slate-500">
                        Belum ada balasan. Tulis balasan anonim pertama di bawah!
                      </p>
                    ) : (
                      <div className="space-y-2 border-l-2 border-[#0a3566]/15 pl-3">
                        {replies.map((rep, idx) => (
                          <div key={rep.id} className="rounded-xl bg-white px-3 py-2 text-xs shadow-2xs">
                            <div className="mb-0.5 flex items-center justify-between text-[10px] font-bold text-slate-500">
                              <span className="text-[#0a3566]">Penjawab #{idx + 1}</span>
                              <span>{fmtDateRelative(rep.created_at)}</span>
                            </div>
                            <p className="whitespace-pre-line leading-relaxed text-[#022638]">{rep.body}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    <form onSubmit={(e) => handleReplySubmit(e, item.id)} className="flex gap-2">
                      <input
                        maxLength={350}
                        value={replyDrafts[item.id] || ''}
                        onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))}
                        placeholder="Tulis balasan anonim..."
                        className="h-10 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs outline-none focus:border-[#0a3566]"
                      />
                      <button
                        type="submit"
                        disabled={replyBusyId === item.id || String(replyDrafts[item.id] || '').trim().length < 2}
                        className="anim-press inline-flex h-10 shrink-0 items-center gap-1 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {replyBusyId === item.id ? '...' : 'Kirim'}
                      </button>
                    </form>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {lightboxUrl && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => setLightboxUrl('')}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-[#022638]/85 p-4"
        >
          <img src={lightboxUrl} alt="Lampiran penuh" className="max-h-[85dvh] max-w-full rounded-2xl object-contain" />
        </div>,
        document.body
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
