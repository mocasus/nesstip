import { Bike, CalendarDays, ExternalLink, MapPin, Megaphone, ShoppingBag, Star } from 'lucide-react';
import { fmtDateRelative, formatDisplayName, ORDER_STATUS_META } from '../data/unnes';
import { VerificationBadges } from './VerificationBadges';

function formatEventDate(value) {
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

export function LobbyFeed({
  announcements = [],
  drivers = [],
  recentOrders = [],
  compact = false
}) {
  const hasAnnouncements = announcements.length > 0;
  const hasDrivers = drivers.length > 0;
  const hasOrders = recentOrders.length > 0;

  if (!hasAnnouncements && !hasDrivers && !hasOrders) return null;

  return (
    <div className="space-y-8">
      {/* Admin Announcements Board */}
      {hasAnnouncements && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#0a3566]">
            <Megaphone className="h-4 w-4 text-[#d4a400]" />
            <span>Event &amp; pengumuman kampus</span>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {announcements.map((a) => {
              const isEvent = a.tone === 'event';
              const eventDateStr = formatEventDate(a.event_date);
              return (
                <div
                  key={a.id}
                  className={`flex flex-col justify-between gap-2.5 rounded-2xl border px-4 py-3.5 ${
                    isEvent
                      ? 'border-[#0a3566]/25 bg-white shadow-xs'
                      : a.tone === 'promo'
                        ? 'border-[#f7ca14] bg-[#fffdf2]'
                        : a.tone === 'alert'
                          ? 'border-rose-200 bg-rose-50/70'
                          : 'border-[#0a3566]/15 bg-[#f4f7fb]'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          isEvent
                            ? 'bg-[#0a3566] text-[#f7ca14]'
                            : a.tone === 'promo'
                              ? 'bg-[#f7ca14] text-[#022638]'
                              : a.tone === 'alert'
                                ? 'bg-rose-600 text-white'
                                : 'bg-[#0a3566] text-white'
                        }`}
                      >
                        {isEvent && <CalendarDays className="h-3 w-3" />}
                        {isEvent ? 'Event' : a.tone === 'promo' ? 'Promo' : a.tone === 'alert' ? 'Penting' : 'Info'}
                      </span>
                      <span className="text-sm font-extrabold text-[#022638]">{a.title}</span>
                    </div>
                    {(eventDateStr || a.location) && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-[#0a3566]">
                        {eventDateStr && (
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays className="h-3.5 w-3.5 text-[#d4a400]" />
                            {eventDateStr}
                          </span>
                        )}
                        {a.location && (
                          <span className="inline-flex items-center gap-1 text-slate-600">
                            <MapPin className="h-3.5 w-3.5 text-[#0a3566]" />
                            {a.location}
                          </span>
                        )}
                      </div>
                    )}
                    {a.body && <p className="whitespace-pre-line text-xs leading-relaxed text-slate-600">{a.body}</p>}
                  </div>
                  {a.cta_url && /^https?:\/\//i.test(a.cta_url) && (
                    <div>
                      <a
                        href={a.cta_url}
                        target="_blank"
                        rel="noreferrer"
                        className="anim-press inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#0a3566] px-3 text-[11px] font-extrabold text-[#f7ca14]"
                      >
                        <span>{a.cta_label || 'Lihat event'}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Drivers & Live Order Feed */}
      {(hasDrivers || hasOrders) && (
        <div className={`grid gap-8 ${compact ? 'lg:grid-cols-1' : 'lg:grid-cols-[1.2fr_0.8fr]'}`}>
          {hasDrivers && (
            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-lg font-extrabold tracking-tight text-[#022638]">
                  Driver &amp; jastiper aktif
                </h3>
                <span className="text-xs font-semibold text-slate-500">
                  {drivers.filter((d) => d.is_online !== false).length} online
                </span>
              </div>

              <div className={`grid gap-3 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2'}`}>
                {drivers.slice(0, 6).map((d) => {
                  const isOnline = d.is_online !== false;
                  const ratingVal = Number(d.rating_avg || 5).toFixed(1);
                  const ratingCnt = Number(d.rating_count || 0);
                  const doneCnt = Number(d.completed_count || 0);
                  return (
                    <div
                      key={d.id}
                      className={`card-hover flex flex-col justify-between gap-2.5 rounded-2xl border bg-white p-3.5 ${
                        d.is_admin_recommended ? 'border-[#f7ca14] bg-[#fffdf4]' : 'border-slate-200'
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
                          <div className="truncate text-sm font-extrabold text-[#022638]">{formatDisplayName(d.full_name)}</div>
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
