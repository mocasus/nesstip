import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Bike,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Info,
  MapPin,
  Megaphone,
  ShoppingBag,
  Sparkles,
  Star
} from 'lucide-react';
import { fmtDateRelative, formatDisplayName, ORDER_STATUS_META } from '../data/unnes';
import { isRecentlyOnline } from '../lib/nesstipApi';
import { VerificationBadges } from './VerificationBadges';

function formatEventTime(value) {
  if (!value) return '';
  try {
    return new Date(value).toLocaleString('id-ID', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '';
  }
}

function getDateTile(value) {
  if (!value) return null;
  try {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return null;
    return {
      day: d.toLocaleString('id-ID', { day: '2-digit' }),
      month: d.toLocaleString('id-ID', { month: 'short' }).replace('.', '').toUpperCase()
    };
  } catch {
    return null;
  }
}

const TONE_META = {
  event: {
    label: 'Event',
    icon: CalendarDays,
    card: 'border-slate-200 border-l-[#0a3566] bg-white',
    badge: 'bg-[#0a3566] text-[#f7ca14]'
  },
  promo: {
    label: 'Promo',
    icon: Sparkles,
    card: 'border-amber-200/80 border-l-[#f7ca14] bg-[#fffdf4]',
    badge: 'bg-[#f7ca14] text-[#022638]'
  },
  alert: {
    label: 'Penting',
    icon: AlertTriangle,
    card: 'border-rose-200/80 border-l-rose-600 bg-rose-50/55',
    badge: 'bg-rose-600 text-white'
  },
  info: {
    label: 'Info',
    icon: Info,
    card: 'border-[#0a3566]/15 border-l-[#0a3566] bg-[#f7f9fc]',
    badge: 'bg-[#e9eff6] text-[#0a3566]'
  }
};

export function LobbyFeed({
  announcements = [],
  drivers = [],
  recentOrders = [],
  compact = false
}) {
  const carouselRef = useRef(null);
  const [activeSlide, setActiveSlide] = useState(0);
  const [showOfflineDrivers, setShowOfflineDrivers] = useState(false);
  const hasAnnouncements = announcements.length > 0;
  const hasDrivers = drivers.length > 0;
  const hasOrders = recentOrders.length > 0;

  if (!hasAnnouncements && !hasDrivers && !hasOrders) return null;

  const isDriverOnlineNow = (d) =>
    d.is_online !== false && (d.last_seen_at ? isRecentlyOnline(d.last_seen_at) : true);
  const sortedDrivers = [...drivers].sort((a, b) => {
    const onDiff = Number(isDriverOnlineNow(b)) - Number(isDriverOnlineNow(a));
    if (onDiff !== 0) return onDiff;
    const recDiff = Number(Boolean(b.is_admin_recommended)) - Number(Boolean(a.is_admin_recommended));
    if (recDiff !== 0) return recDiff;
    const rateDiff = Number(b.rating_avg || 5) - Number(a.rating_avg || 5);
    if (rateDiff !== 0) return rateDiff;
    return Number(b.completed_count || 0) - Number(a.completed_count || 0);
  });
  const onlineDriversList = sortedDrivers.filter(isDriverOnlineNow);
  const offlineDriversList = sortedDrivers.filter((d) => !isDriverOnlineNow(d));
  const visibleDrivers =
    onlineDriversList.length > 0 && !showOfflineDrivers
      ? onlineDriversList.slice(0, 6)
      : sortedDrivers.slice(0, showOfflineDrivers ? 12 : 6);

  const scrollToSlide = (idx) => {
    const el = carouselRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(announcements.length - 1, idx));
    const child = el.children[clamped];
    if (child && typeof child.scrollIntoView === 'function') {
      child.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' });
    }
    setActiveSlide(clamped);
  };

  const handleCarouselScroll = () => {
    const el = carouselRef.current;
    if (!el || !el.children.length) return;
    const left = el.scrollLeft;
    let best = 0;
    let minDiff = Infinity;
    for (let i = 0; i < el.children.length; i += 1) {
      const diff = Math.abs(el.children[i].offsetLeft - el.offsetLeft - left);
      if (diff < minDiff) {
        minDiff = diff;
        best = i;
      }
    }
    if (best !== activeSlide) setActiveSlide(best);
  };

  return (
    <div className="min-w-0 max-w-full space-y-8 overflow-x-clip">
      {/* Polished Sliding Announcements & Campus Events Carousel */}
      {hasAnnouncements && (
        <section className="space-y-3" aria-label="Event dan pengumuman kampus">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#fff6cf] text-[#9a7200]">
                <Megaphone className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-extrabold tracking-tight text-[#022638]">
                Event &amp; info kampus
              </h2>
              <span className="num rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                {announcements.length}
              </span>
            </div>

            {announcements.length > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => scrollToSlide(activeSlide - 1)}
                  disabled={activeSlide === 0}
                  aria-label="Geser ke info sebelumnya"
                  className="anim-press flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-[#0a3566] hover:bg-[#eef3f8] disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSlide(activeSlide + 1)}
                  disabled={activeSlide >= announcements.length - 1}
                  aria-label="Geser ke info berikutnya"
                  className="anim-press flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-[#0a3566] hover:bg-[#eef3f8] disabled:opacity-35"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          <div
            ref={carouselRef}
            onScroll={handleCarouselScroll}
            className="flex snap-x snap-mandatory items-stretch gap-3 overflow-x-auto pb-2 [scrollbar-width:none]"
          >
            {announcements.map((a) => {
              const tone = TONE_META[a.tone] || TONE_META.info;
              const ToneIcon = tone.icon;
              const isEvent = a.tone === 'event';
              const dateTile = isEvent ? getDateTile(a.event_date) : null;
              const eventTimeStr = formatEventTime(a.event_date);

              return (
                <article
                  key={a.id}
                  className={`surface-card card-hover flex min-w-0 shrink-0 snap-start flex-col justify-between gap-3 rounded-2xl border border-l-4 p-4 sm:p-5 ${
                    announcements.length === 1
                      ? 'w-full'
                      : 'w-[86vw] max-w-[440px] sm:w-[420px] lg:w-[440px]'
                  } ${tone.card}`}
                >
                  <div className="flex items-start gap-3.5">
                    {dateTile ? (
                      <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-[#0a3566] text-white shadow-xs">
                        <span className="num text-lg font-extrabold leading-none text-[#f7ca14]">
                          {dateTile.day}
                        </span>
                        <span className="mt-1 text-[10px] font-bold tracking-wider text-blue-100">
                          {dateTile.month}
                        </span>
                      </div>
                    ) : (
                      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone.badge}`}>
                        <ToneIcon className="h-4 w-4" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${tone.badge}`}>
                          {tone.label}
                        </span>
                        {a.created_at && (
                          <span className="text-[11px] font-medium text-slate-400">
                            {fmtDateRelative(a.created_at)}
                          </span>
                        )}
                      </div>

                      <h3 className="text-[15px] font-extrabold leading-snug text-[#022638]">
                        {a.title}
                      </h3>

                      {(eventTimeStr || a.location) && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-xs font-semibold text-[#0a3566]">
                          {eventTimeStr && (
                            <span className="inline-flex items-center gap-1">
                              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[#d4a400]" />
                              {eventTimeStr}
                            </span>
                          )}
                          {a.location && (
                            <span className="inline-flex items-center gap-1 text-slate-600">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0a3566]" />
                              {a.location}
                            </span>
                          )}
                        </div>
                      )}

                      {a.body && (
                        <p className="whitespace-pre-line text-xs leading-relaxed text-slate-600 sm:text-[13px]">
                          {a.body}
                        </p>
                      )}
                    </div>
                  </div>

                  {a.cta_url && /^https?:\/\//i.test(a.cta_url) && (
                    <div className="flex justify-end border-t border-slate-100/90 pt-3">
                      <a
                        href={a.cta_url}
                        target="_blank"
                        rel="noreferrer"
                        className="anim-press inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
                      >
                        <span>{a.cta_label || 'Lihat detail'}</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {announcements.length > 1 && (
            <div className="flex items-center justify-center gap-1.5 pt-0.5">
              {announcements.map((a, idx) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => scrollToSlide(idx)}
                  aria-label={`Lihat info ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-[width,background-color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                    idx === activeSlide
                      ? 'w-6 bg-[#0a3566]'
                      : 'w-1.5 bg-slate-300 hover:bg-slate-400'
                  }`}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Drivers & Live Order Feed */}
      {(hasDrivers || hasOrders) && (
        <div className={`grid items-start gap-6 lg:gap-8 ${compact ? 'lg:grid-cols-1' : 'lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]'}`}>
          {hasDrivers && (
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-lg font-extrabold tracking-tight text-[#022638]">
                  Driver &amp; jastiper aktif
                </h3>
                <span className={`inline-flex items-center gap-1.5 text-xs font-bold ${onlineDriversList.length > 0 ? 'text-emerald-700' : 'text-slate-500'}`}>
                  <span className={`h-2 w-2 rounded-full ${onlineDriversList.length > 0 ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                  {onlineDriversList.length > 0
                    ? `${onlineDriversList.length} online sekarang`
                    : 'Belum ada yang online'}
                </span>
              </div>

              {onlineDriversList.length === 0 && (
                <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50/80 px-3 py-2 text-[11px] font-medium text-slate-600">
                  Driver online otomatis muncul di urutan pertama. Saat ini menampilkan driver siaga.
                </p>
              )}

              <div className="flex snap-x snap-mandatory items-stretch gap-3 overflow-x-auto pb-1 [scrollbar-width:none] sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0">
                {visibleDrivers.map((d) => {
                  const isOnline = isDriverOnlineNow(d);
                  const ratingVal = Number(d.rating_avg || 5).toFixed(1);
                  const ratingCnt = Number(d.rating_count || 0);
                  const doneCnt = Number(d.completed_count || 0);
                  return (
                    <div
                      key={d.id}
                      className={`surface-card card-hover flex h-full min-w-0 w-[80%] shrink-0 snap-start flex-col justify-between gap-2.5 rounded-2xl border bg-white p-3.5 sm:w-full sm:shrink ${
                        !isOnline
                          ? 'border-slate-200/70 opacity-80'
                          : d.is_admin_recommended
                            ? 'border-[#f7ca14] bg-[#fffdf4]'
                            : 'border-slate-200/80'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0a3566] text-sm font-extrabold text-[#f7ca14]">
                          {d.avatar_url ? (
                            <img
                              src={d.avatar_url}
                              alt={formatDisplayName(d.full_name)}
                              referrerPolicy="no-referrer"
                              className="h-full w-full rounded-xl object-cover"
                            />
                          ) : (
                            formatDisplayName(d.full_name).charAt(0).toUpperCase()
                          )}
                          <span
                            title={isOnline ? 'Online' : 'Offline'}
                            className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white ${
                              isOnline ? 'bg-emerald-500' : 'bg-slate-400'
                            }`}
                          />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="truncate text-sm font-extrabold text-[#022638]">{formatDisplayName(d.full_name)}</div>
                            <span
                              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide ${
                                isOnline
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {isOnline ? 'Online' : 'Off'}
                            </span>
                          </div>
                          <p className="truncate text-[11px] text-slate-500">
                            {d.vehicle_info || (isOnline ? 'Siap antar area UNNES' : 'Sedang istirahat')}
                          </p>
                          <VerificationBadges profile={d} compact />
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-600">
                        <span className="inline-flex items-center gap-1 font-bold text-[#755800]">
                          <Star className="h-3.5 w-3.5 fill-[#f7ca14] text-[#d4a400]" />
                          <span className="num">{ratingVal}</span>
                          <span className="font-medium text-slate-500">({ratingCnt})</span>
                        </span>
                        <span className="num font-semibold text-slate-500">
                          {doneCnt} selesai
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {onlineDriversList.length > 0 && offlineDriversList.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowOfflineDrivers((v) => !v)}
                  className="text-xs font-bold text-[#0a3566] hover:underline"
                >
                  {showOfflineDrivers
                    ? 'Tampilkan driver online saja'
                    : `Lihat ${offlineDriversList.length} driver lainnya (offline)`}
                </button>
              )}
            </div>
          )}

          {hasOrders && (
            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-lg font-extrabold tracking-tight text-[#022638]">
                  Aktivitas rute terbaru
                </h3>
                <span className="text-xs font-semibold text-slate-500">Anonim &amp; live</span>
              </div>

              <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                {recentOrders.slice(0, 6).map((o) => {
                  const st = ORDER_STATUS_META[o.status] || ORDER_STATUS_META.open;
                  return (
                    <div key={o.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                            o.service_type === 'jastip'
                              ? 'bg-[#fff6cf] text-[#755800]'
                              : 'bg-[#e9eff6] text-[#0a3566]'
                          }`}
                        >
                          {o.service_type === 'jastip' ? (
                            <ShoppingBag className="h-3.5 w-3.5" />
                          ) : (
                            <Bike className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-bold text-[#022638]">
                            {o.pickup_detail} → {o.dropoff_detail}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {fmtDateRelative(o.created_at)}
                            {o.distance_km > 0 ? ` · ${o.distance_km} km` : ''}
                          </div>
                        </div>
                      </div>
                      <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${st.color}`}>
                        {st.short}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
