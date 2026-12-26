import { Bike, ClipboardList, HelpCircle, LogOut, MessageSquareHeart, Shield, ShoppingBag, User } from 'lucide-react';
import { hasValidWaPhone } from '../data/unnes';
import { CsSupportButton } from './CsSupportButton';
import { InstallPwaButton } from './InstallPwaButton';

export function Navbar({ profile, activeTab, onTabChange, onOpenQna, onSignOut, openCount = 0, onlineCount = 1 }) {
  const isDriver = profile?.driver_status === 'approved' || profile?.role === 'admin';
  const isAdmin = profile?.role === 'admin';
  const missingWa = Boolean(profile) && !hasValidWaPhone(profile);

  const navItems = [
    { id: 'home', label: 'Beranda', icon: ShoppingBag },
    { id: 'orders', label: 'Pesanan', icon: ClipboardList },
    { id: 'menfess', label: 'Menfess', icon: MessageSquareHeart },
    ...(isDriver ? [{ id: 'driver', label: 'Driver', icon: Bike, badge: openCount }] : []),
    ...(isAdmin ? [{ id: 'admin', label: 'Admin', icon: Shield }] : []),
    { id: 'profile', label: 'Profil', icon: User, dot: missingWa }
  ];

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[#0a3566]/10 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <button
            type="button"
            onClick={() => onTabChange('home')}
            className="anim-press flex items-center gap-2.5 text-left"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#0a3566]/10 bg-white p-1 shadow-sm">
              <img
                src="/logo-unnes-emblem.png"
                alt="Logo UNNES"
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-base font-extrabold tracking-tight text-[#022638]">Nesstip</span>
                <span className="rounded-md bg-[#f7ca14] px-1.5 py-0.5 text-[10px] font-extrabold text-[#022638]">
                  UNNES
                </span>
              </div>
              <p className="hidden text-[11px] font-medium text-slate-500 sm:block">
                Anjem &amp; Jastip Kampus Konservasi
              </p>
            </div>
          </button>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Menu utama">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`anim-press inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold ${
                    active
                      ? 'bg-[#0a3566] text-white'
                      : 'text-[#333333] hover:bg-[#e9eff6]'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-[#f7ca14]' : ''}`} />
                  {item.label}
                  {item.badge > 0 && (
                    <span className="rounded-full bg-[#f7ca14] px-1.5 py-0.5 text-[10px] font-extrabold text-[#022638]">
                      {item.badge}
                    </span>
                  )}
                  {item.dot && (
                    <span className="h-2 w-2 rounded-full bg-amber-400" title="Isi No. WhatsApp" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <span
              title="Pengguna sedang online di Nesstip"
              className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 sm:inline-flex"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <span className="num">{Math.max(1, onlineCount)} online</span>
            </span>
            <InstallPwaButton compact />
            {onOpenQna && (
              <button
                type="button"
                onClick={onOpenQna}
                title="Panduan & QnA"
                aria-label="Buka panduan dan tanya jawab"
                className="anim-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0a3566] hover:bg-[#eef3f8]"
              >
                <HelpCircle className="h-4 w-4" />
              </button>
            )}
            <CsSupportButton variant="icon" />
            <button
              type="button"
              onClick={() => onTabChange('profile')}
              title={profile?.full_name || 'Profil'}
              className="anim-press flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#0a3566]/15 bg-[#0a3566] text-xs font-extrabold text-[#f7ca14]"
            >
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={profile.full_name || 'Profil'}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                (profile?.full_name || 'N').charAt(0).toUpperCase()
              )}
            </button>
            <button
              type="button"
              onClick={onSignOut}
              title="Keluar"
              className="anim-press inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
        aria-label="Navigasi bawah"
      >
        <div className="grid h-16" style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition-colors ${
                  active ? 'text-[#0a3566]' : 'text-slate-500'
                }`}
              >
                <span className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${active ? 'bg-[#f7ca14]/25' : ''}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <span>{item.label}</span>
                {item.badge > 0 && (
                  <span className="absolute right-[22%] top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#f7ca14] px-1 text-[9px] font-extrabold text-[#022638]">
                    {item.badge}
                  </span>
                )}
                {item.dot && (
                  <span className="absolute right-[28%] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-amber-400" aria-label="No. WA belum diisi" />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
