import { Bike, ClipboardList, HelpCircle, LogOut, MessageSquareHeart, Shield, ShoppingBag, User } from 'lucide-react';
import { formatDisplayName, hasValidWaPhone } from '../data/unnes';
import { CsSupportButton } from './CsSupportButton';
import { InstallPwaButton } from './InstallPwaButton';

export function Navbar({ profile, activeTab, onTabChange, onOpenQna, onSignOut, openCount = 0, onlineCount = 1 }) {
  const isDriver = profile?.driver_status === 'approved' || profile?.role === 'admin';
  const isAdmin = profile?.role === 'admin';
  const missingWa = Boolean(profile) && !hasValidWaPhone(profile);
  const firstName = formatDisplayName(profile?.full_name || 'Akun').split(/\s+/)[0];

  // Desktop bar drops duplicate "Profil" (accessed cleanly via the account chip on the right)
  const desktopNavItems = [
    { id: 'home', label: 'Beranda', icon: ShoppingBag },
    { id: 'orders', label: 'Pesanan', icon: ClipboardList },
    { id: 'menfess', label: 'Menfess', icon: MessageSquareHeart },
    ...(isDriver ? [{ id: 'driver', label: 'Driver', icon: Bike, badge: openCount }] : []),
    ...(isAdmin ? [{ id: 'admin', label: 'Admin', icon: Shield }] : [])
  ];

  const mobileNavItems = [
    ...desktopNavItems,
    { id: 'profile', label: 'Profil', icon: User, dot: missingWa }
  ];

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          {/* Left: Clean Brand Lockup */}
          <button
            type="button"
            onClick={() => onTabChange('home')}
            className="anim-press flex shrink-0 items-center gap-2.5 text-left"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/80 bg-white p-1.5 shadow-2xs">
              <img
                src="/logo-unnes-emblem.png"
                alt="Logo UNNES"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[17px] font-extrabold tracking-[-0.03em] text-[#022638]">
                Nesstip
              </span>
              <span className="rounded-md bg-[#f7ca14] px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-[#022638]">
                UNNES
              </span>
            </div>
          </button>

          {/* Center: Spacious Segmented Nav Bar (Desktop) */}
          <nav
            className="hidden items-center gap-1 rounded-2xl border border-slate-200/70 bg-slate-100/80 p-1 md:flex"
            aria-label="Menu utama"
          >
            {desktopNavItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`anim-press inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-[13px] font-bold transition-colors ${
                    active
                      ? 'bg-[#0a3566] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white/80 hover:text-[#022638]'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#f7ca14]' : ''}`} />
                  <span>{item.label}</span>
                  {item.badge > 0 && (
                    <span className="num rounded-full bg-[#f7ca14] px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-[#022638]">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Tidy Grouped Utility Controls */}
          <div className="flex shrink-0 items-center gap-2">
            <span
              title="Pengguna sedang online di Nesstip"
              className="hidden items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 xl:inline-flex"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <span className="num">{Math.max(1, onlineCount)} online</span>
            </span>

            <InstallPwaButton compact />

            {/* Grouped Help & CS Pill */}
            <div className="inline-flex items-center gap-0.5 rounded-xl border border-slate-200/80 bg-slate-50/80 p-0.5">
              {onOpenQna && (
                <button
                  type="button"
                  onClick={onOpenQna}
                  title="Panduan & QnA"
                  aria-label="Buka panduan dan tanya jawab"
                  className="anim-press inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#0a3566] hover:bg-white hover:shadow-2xs"
                >
                  <HelpCircle className="h-4 w-4" />
                </button>
              )}
              <CsSupportButton
                variant="icon"
                className="h-8 w-8 rounded-lg border-0 bg-transparent text-emerald-700 hover:bg-emerald-50"
              />
            </div>

            {/* Clean Account Chip (opens Profil) */}
            <button
              type="button"
              onClick={() => onTabChange('profile')}
              title={`Profil · ${profile?.full_name || 'Akun'}`}
              className={`anim-press relative hidden h-9 items-center gap-2 rounded-full border pl-1 pr-3 text-xs font-bold transition-colors md:inline-flex ${
                activeTab === 'profile'
                  ? 'border-[#0a3566] bg-[#eef3f8] text-[#0a3566]'
                  : 'border-slate-200/80 bg-white text-[#022638] hover:border-slate-300'
              }`}
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#0a3566] text-[11px] font-extrabold text-[#f7ca14]">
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
              </span>
              <span className="max-w-[88px] truncate">{firstName}</span>
              {missingWa && (
                <span className="h-2 w-2 rounded-full bg-amber-400" title="No. WA belum diisi" />
              )}
            </button>

            <button
              type="button"
              onClick={onSignOut}
              title="Keluar"
              aria-label="Keluar dari akun"
              className="anim-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
        aria-label="Navigasi bawah"
      >
        <div className="grid h-16" style={{ gridTemplateColumns: `repeat(${mobileNavItems.length}, minmax(0, 1fr))` }}>
          {mobileNavItems.map((item) => {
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
