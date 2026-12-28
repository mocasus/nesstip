import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Bell,
  BellRing,
  CheckCheck,
  ExternalLink,
  Megaphone,
  PackageCheck,
  Rocket,
  ScrollText,
  Tag,
  X
} from 'lucide-react';
import { fmtDateRelative } from '../data/unnes';

const CAT_META = {
  update: { label: 'Update', icon: Rocket, cls: 'bg-[#0a3566] text-[#f7ca14]' },
  promo: { label: 'Promo', icon: Tag, cls: 'bg-[#f7ca14] text-[#022638]' },
  order: { label: 'Order', icon: PackageCheck, cls: 'bg-emerald-600 text-white' },
  alert: { label: 'Penting', icon: AlertTriangle, cls: 'bg-rose-600 text-white' },
  info: { label: 'Info', icon: Megaphone, cls: 'bg-[#e9eff6] text-[#0a3566]' }
};

export function NotificationCenter({
  notifications = [],
  readIds = [],
  onMarkRead,
  onMarkAllRead,
  onNavigateTab,
  onOpenPatchNotes
}) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('all');
  const [anchorRect, setAnchorRect] = useState(null);
  const btnRef = useRef(null);
  const panelRef = useRef(null);

  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const unreadCount = useMemo(
    () => notifications.filter((n) => !readSet.has(n.id)).length,
    [notifications, readSet]
  );

  const visibleList = useMemo(() => {
    if (filter === 'update') {
      return notifications.filter((n) => n.category === 'update' || n.link_tab === 'patch_notes');
    }
    return notifications;
  }, [notifications, filter]);

  useEffect(() => {
    if (!open) return undefined;
    const syncRect = () => {
      if (btnRef.current) setAnchorRect(btnRef.current.getBoundingClientRect());
    };
    syncRect();
    const isMobile = window.innerWidth < 640;
    const prevOverflow = isMobile ? document.body.style.overflow : null;
    if (isMobile) document.body.style.overflow = 'hidden';
    const onDown = (e) => {
      if (
        panelRef.current && !panelRef.current.contains(e.target) &&
        btnRef.current && !btnRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', syncRect);
    return () => {
      if (prevOverflow !== null) document.body.style.overflow = prevOverflow;
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', syncRect);
    };
  }, [open]);

  const handleClickItem = (n) => {
    if (!readSet.has(n.id)) onMarkRead?.(n.id);
    if (n.link_tab === 'patch_notes') {
      setOpen(false);
      const verMatch = `${n.title || ''} ${n.body || ''}`.match(/v\d+\.\d+(?:\.\d+)?/i);
      onOpenPatchNotes?.(verMatch ? verMatch[0].toLowerCase() : '');
      return;
    }
    if (n.link_tab) {
      setOpen(false);
      onNavigateTab?.(n.link_tab);
      return;
    }
    if (n.link_url && /^https?:\/\//i.test(n.link_url)) {
      window.open(n.link_url, '_blank', 'noreferrer');
    }
  };

  // Compute safe desktop popover coordinates (portaled OUTSIDE <header> backdrop-blur containing block!)
  const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 640;
  const desktopTop =
    isDesktop && anchorRect
      ? Math.max(8, Math.min(window.innerHeight - 240, Math.round(anchorRect.bottom + 8)))
      : 0;
  const desktopStyle =
    isDesktop && anchorRect
      ? {
          top: desktopTop,
          right: Math.max(12, Math.round(window.innerWidth - anchorRect.right)),
          maxHeight: Math.max(260, Math.min(500, window.innerHeight - desktopTop - 16))
        }
      : undefined;

  return (
    <div className="relative">
      <button
        ref={btnRef}
        type="button"
        onClick={() => {
          if (!open && btnRef.current) {
            setAnchorRect(btnRef.current.getBoundingClientRect());
          }
          setOpen((v) => !v);
        }}
        aria-label={`Notifikasi${unreadCount > 0 ? ` (${unreadCount} belum dibaca)` : ''}`}
        aria-expanded={open}
        className={`anim-press relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border shadow-2xs transition-colors ${
          open
            ? 'border-[#0a3566] bg-[#0a3566] text-[#f7ca14]'
            : 'border-slate-200/90 bg-white text-[#0a3566] hover:bg-slate-50'
        }`}
      >
        {unreadCount > 0 ? <BellRing className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
        {unreadCount > 0 && (
          <span className="anim-badge-pop num absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-extrabold text-white shadow-xs">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Portal directly into document.body so backdrop-blur on <header> NEVER clips fixed positioning! */}
      {open && typeof document !== 'undefined' && createPortal(
        <>
          <div
            onClick={() => setOpen(false)}
            className="anim-fade fixed inset-0 z-[140] bg-[#022638]/45 backdrop-blur-[1px] sm:bg-transparent sm:backdrop-blur-none"
          />

          <div
            ref={panelRef}
            role="dialog"
            aria-label="Pusat notifikasi"
            style={desktopStyle}
            className="anim-dialog fixed inset-x-0 bottom-0 z-[150] flex max-h-[82dvh] flex-col overflow-hidden rounded-t-3xl border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] text-[#022638] shadow-[0_-12px_40px_-12px_rgba(2,38,56,0.22)] sm:inset-x-auto sm:bottom-auto sm:w-[380px] sm:rounded-2xl sm:border sm:pb-0 sm:shadow-xl"
          >
            {/* Mobile grab handle */}
            <div className="flex shrink-0 justify-center pb-1 pt-2.5 sm:hidden" aria-hidden="true">
              <span className="h-1 w-10 rounded-full bg-slate-200" />
            </div>

            {/* Header */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0a3566] text-[#f7ca14]">
                  <Bell className="h-3.5 w-3.5" />
                </span>
                <h3 className="text-sm font-extrabold text-[#022638]">Notifikasi</h3>
                {unreadCount > 0 && (
                  <span className="num rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                    {unreadCount} baru
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onMarkAllRead?.()}
                    className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#eef3f8] px-2.5 text-[10px] font-bold text-[#0a3566] hover:bg-[#dfe8f2]"
                  >
                    <CheckCheck className="h-3 w-3" /> Baca semua
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Tutup notifikasi"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Filter & Patch Notes Shortcut */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-4 py-2">
              <div className="flex gap-1">
                {[
                  { id: 'all', label: `Semua (${notifications.length})` },
                  { id: 'update', label: 'Update' }
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFilter(t.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      filter === t.id ? 'bg-[#0a3566] text-[#f7ca14]' : 'text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenPatchNotes?.();
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-extrabold text-[#0a3566] hover:bg-[#e9eff6]"
              >
                <ScrollText className="h-3.5 w-3.5" />
                <span>Patch Notes</span>
                <ExternalLink className="h-3 w-3 opacity-60" />
              </button>
            </div>

            {/* List */}
            <div className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto overscroll-contain">
              {visibleList.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                    <Bell className="h-5 w-5" />
                  </span>
                  <div className="space-y-0.5">
                    <p className="text-xs font-extrabold text-[#022638]">Belum ada notifikasi</p>
                    <p className="text-[11px] text-slate-500">
                      Info terbaru, promo, dan update aplikasi akan muncul di sini.
                    </p>
                  </div>
                </div>
              ) : (
                visibleList.map((n) => {
                  const meta = CAT_META[n.category] || CAT_META.info;
                  const Icon = meta.icon;
                  const unread = !readSet.has(n.id);
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => handleClickItem(n)}
                      className={`relative flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 ${
                        unread ? 'bg-[#f4f8fc]' : 'bg-white'
                      }`}
                    >
                      {unread && (
                        <span className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-[#0a3566]" aria-hidden="true" />
                      )}
                      <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl shadow-2xs ${meta.cls}`}>
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className={`text-xs leading-snug ${unread ? 'font-extrabold text-[#022638]' : 'font-bold text-slate-700'}`}>
                            {n.title}
                          </span>
                          {unread && (
                            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-rose-500" aria-label="Belum dibaca" />
                          )}
                        </div>
                        {n.body && (
                          <p className="line-clamp-2 text-[11px] leading-relaxed text-slate-600">{n.body}</p>
                        )}
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-slate-400">
                          <span className="font-bold text-[#0a3566]/80">{meta.label}</span>
                          <span>·</span>
                          <span>{fmtDateRelative(n.created_at)}</span>
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </>,
        document.body
      )}
    </div>
  );
}
