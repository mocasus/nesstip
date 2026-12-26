import { useEffect, useState } from 'react';
import {
  Bike,
  ClipboardList,
  HelpCircle,
  LogOut,
  MessageSquareHeart,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Shield,
  ShoppingBag,
  Store,
  User,
  X
} from 'lucide-react';
import { buildCsWaUrl, formatDisplayName, hasValidWaPhone } from '../data/unnes';
import { CsSupportButton } from './CsSupportButton';
import { InstallPwaButton } from './InstallPwaButton';
import { WhatsAppIcon } from './WhatsAppIcon';

const TAB_TITLES = {
  home: 'Beranda',
  orders: 'Pesanan Saya',
  open_po: 'Open PO Jastip',
  menfess: 'Menfess Anonim',
  driver: 'Panel Driver',
  admin: 'Panel Admin',
  profile: 'Profil & Akun'
};

export function Navbar({
  profile,
  activeTab,
  onTabChange,
  onOpenQna,
  onSignOut,
  openCount = 0,
  onlineCount = 1,
  collapsed = false,
  onToggleCollapse
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isDriver = profile?.driver_status === 'approved' || profile?.role === 'admin';
  const isAdmin = profile?.role === 'admin';
  const missingWa = Boolean(profile) && !hasValidWaPhone(profile);
  const fullName = formatDisplayName(profile?.full_name || 'Akun');
  const roleLabel = profile?.role === 'admin' ? 'Admin' : isDriver ? 'Driver' : 'Pemesan';

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileMenuOpen]);

  const handleNav = (tabId) => {
    setMobileMenuOpen(false);
    onTabChange(tabId);
  };

  const primaryItems = [
    { id: 'home', label: 'Beranda', icon: ShoppingBag },
    { id: 'orders', label: 'Pesanan', icon: ClipboardList },
    { id: 'open_po', label: 'Open PO', icon: Store, chip: 'Baru' },
    ...(isDriver ? [{ id: 'driver', label: 'Driver', icon: Bike, badge: openCount }] : []),
    { id: 'menfess', label: 'Menfess', icon: MessageSquareHeart }
  ];

  // Bottombar mobile tepat 4 menu utama — Open PO & fitur tambahan ada di Sidebar/Menu drawer
  const mobileNavItems = [
    { id: 'home', label: 'Beranda', icon: ShoppingBag },
    { id: 'orders', label: 'Pesanan', icon: ClipboardList },
    isDriver
      ? { id: 'driver', label: 'Driver', icon: Bike, badge: openCount }
      : { id: 'menfess', label: 'Menfess', icon: MessageSquareHeart },
    { id: 'profile', label: 'Profil', icon: User, dot: missingWa }
  ];

  const isDrawerTabActive = activeTab === 'open_po' || activeTab === 'admin' || (isDriver && activeTab === 'menfess');

  return (
    <>
      {/* Desktop Collapsible Sidebar (Animate UI transition.collapse 280ms) */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-slate-200/80 bg-white transition-[width] duration-[280ms] ease-[cubic-bezier(0.77,0,0.175,1)] lg:flex ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
        aria-label="Navigasi sidebar"
      >
        {/* Brand */}
        <div className={`flex h-16 shrink-0 items-center border-b border-slate-100 ${collapsed ? 'justify-center px-2' : 'justify-between px-4'}`}>
          <button
            type="button"
            onClick={() => onTabChange('home')}
            title="Beranda Nesstip"
            className="anim-press flex min-w-0 items-center gap-2.5 text-left"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-white p-1.5 shadow-2xs">
              <img
                src="/logo-unnes-emblem.png"
                alt="Logo UNNES"
                className="h-full w-full object-contain"
              />
            </div>
            {!collapsed && (
              <div className="min-w-0 leading-tight">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[16px] font-extrabold tracking-[-0.03em] text-[#022638]">Nesstip</span>
                  <span className="rounded bg-[#f7ca14] px-1.5 py-0.5 text-[9px] font-extrabold leading-none text-[#022638]">
                    UNNES
                  </span>
                </div>
                <span className="block truncate text-[10px] font-medium text-slate-400">Anjem &amp; Jastip Kampus</span>
              </div>
            )}
          </button>

          {!collapsed && onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Perkecil sidebar"
              aria-label="Perkecil sidebar"
              className="anim-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-[#f8fafc] text-[#0a3566] hover:bg-[#eef3f8]"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Grouped Navigation Links */}
        <div className={`flex-1 space-y-5 overflow-y-auto py-4 ${collapsed ? 'px-2' : 'px-3'}`}>
          <div className="space-y-1">
            {!collapsed && (
              <div className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                Menu Utama
              </div>
            )}
            {primaryItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={collapsed ? item.label : undefined}
                  onClick={() => onTabChange(item.id)}
                  className={`anim-press group relative flex h-10 w-full items-center rounded-xl text-[13px] font-bold transition-[background-color,color,transform] duration-150 ${
                    collapsed ? 'justify-center px-0' : 'justify-between px-3'
                  } ${
                    active
                      ? 'bg-[#0a3566] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-[#f1f5f9] hover:text-[#022638]'
                  }`}
                >
                  {active && !collapsed && (
                    <span className="anim-badge-pop absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#f7ca14]" aria-hidden="true" />
                  )}
                  <span className={`flex items-center ${collapsed ? '' : 'gap-2.5 pl-1'}`}>
                    <Icon className={`h-4 w-4 shrink-0 transition-transform duration-150 ${active ? 'text-[#f7ca14]' : 'text-slate-500'}`} />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!collapsed && item.badge > 0 && (
                    <span className="anim-badge-pop num rounded-full bg-[#f7ca14] px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-[#022638]">
                      {item.badge}
                    </span>
                  )}
                  {!collapsed && !item.badge && item.chip && (
                    <span className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${active ? 'bg-[#f7ca14]/20 text-[#f7ca14]' : 'bg-[#fff6cf] text-[#755800]'}`}>
                      {item.chip}
                    </span>
                  )}
                  {collapsed && item.badge > 0 && (
                    <span className="anim-badge-pop absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#f7ca14] px-1 text-[9px] font-extrabold text-[#022638]">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {isAdmin && (
            <div className="space-y-1">
              {!collapsed && (
                <div className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  Manajemen
                </div>
              )}
              <button
                type="button"
                title={collapsed ? 'Panel Admin' : undefined}
                onClick={() => onTabChange('admin')}
                className={`anim-press relative flex h-10 w-full items-center rounded-xl text-[13px] font-bold transition-[background-color,color,transform] duration-150 ${
                  collapsed ? 'justify-center px-0' : 'gap-2.5 px-3'
                } ${
                  activeTab === 'admin'
                    ? 'bg-[#0a3566] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-[#f1f5f9] hover:text-[#022638]'
                }`}
              >
                {activeTab === 'admin' && !collapsed && (
                  <span className="anim-badge-pop absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#f7ca14]" aria-hidden="true" />
                )}
                <Shield className={`h-4 w-4 shrink-0 ${activeTab === 'admin' ? 'text-[#f7ca14]' : 'text-slate-500'}`} />
                {!collapsed && <span>Panel Admin</span>}
              </button>
            </div>
          )}

          <div className="space-y-1">
            {!collapsed && (
              <div className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                Akun &amp; Bantuan
              </div>
            )}
            <button
              type="button"
              title={collapsed ? 'Profil' : undefined}
              onClick={() => onTabChange('profile')}
              className={`anim-press relative flex h-10 w-full items-center rounded-xl text-[13px] font-bold transition-[background-color,color,transform] duration-150 ${
                collapsed ? 'justify-center px-0' : 'justify-between px-3'
              } ${
                activeTab === 'profile'
                  ? 'bg-[#0a3566] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-[#f1f5f9] hover:text-[#022638]'
              }`}
            >
              {activeTab === 'profile' && !collapsed && (
                <span className="anim-badge-pop absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#f7ca14]" aria-hidden="true" />
              )}
              <span className={`flex items-center ${collapsed ? '' : 'gap-2.5 pl-1'}`}>
                <User className={`h-4 w-4 shrink-0 ${activeTab === 'profile' ? 'text-[#f7ca14]' : 'text-slate-500'}`} />
                {!collapsed && <span>Profil</span>}
              </span>
              {!collapsed && missingWa && (
                <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-800">
                  Isi WA
                </span>
              )}
              {collapsed && missingWa && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-400" />
              )}
            </button>
            {onOpenQna && (
              <button
                type="button"
                title={collapsed ? 'Panduan & QnA' : undefined}
                onClick={onOpenQna}
                className={`anim-press flex h-10 w-full items-center rounded-xl text-[13px] font-bold text-slate-600 hover:bg-[#f1f5f9] hover:text-[#022638] ${
                  collapsed ? 'justify-center px-0' : 'gap-2.5 px-3'
                }`}
              >
                <HelpCircle className="h-4 w-4 shrink-0 text-slate-500" />
                {!collapsed && <span>Panduan &amp; QnA</span>}
              </button>
            )}
            <a
              href={buildCsWaUrl()}
              target="_blank"
              rel="noreferrer"
              title={collapsed ? 'CS WhatsApp' : undefined}
              className={`anim-press flex h-10 w-full items-center rounded-xl text-[13px] font-bold text-[#128C7E] hover:bg-[#25D366]/10 ${
                collapsed ? 'justify-center px-0' : 'gap-2.5 px-3'
              }`}
            >
              <WhatsAppIcon className="h-4 w-4 shrink-0 text-[#25D366]" />
              {!collapsed && <span>CS WhatsApp</span>}
            </a>
          </div>
        </div>

        {/* Bottom Account Summary Card */}
        <div className="shrink-0 space-y-2 border-t border-slate-100 p-2.5">
          {collapsed && onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Lebarkan sidebar"
              aria-label="Lebarkan sidebar"
              className="anim-press mx-auto flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-[#f8fafc] text-[#0a3566] hover:bg-[#eef3f8]"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}
          <div className={`flex items-center rounded-2xl border border-slate-200/80 bg-[#f8fafc] ${collapsed ? 'flex-col gap-1.5 p-1.5' : 'justify-between gap-2 p-2.5'}`}>
            <button
              type="button"
              onClick={() => onTabChange('profile')}
              title={collapsed ? fullName : undefined}
              className={`flex min-w-0 items-center text-left ${collapsed ? 'justify-center' : 'flex-1 gap-2.5'}`}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#0a3566] text-xs font-extrabold text-[#f7ca14]">
                {profile?.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={fullName}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  fullName.charAt(0).toUpperCase()
                )}
              </span>
              {!collapsed && (
                <span className="min-w-0">
                  <span className="block truncate text-xs font-extrabold text-[#022638]">{fullName}</span>
                  <span className="block text-[10px] font-semibold text-slate-500">{roleLabel}</span>
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={onSignOut}
              title="Keluar"
              aria-label="Keluar dari akun"
              className="anim-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Slim Topbar (desktop shows toggle + context; mobile/tablet shows unmistakable Menu/Sidebar button) */}
      <header
        className={`sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 backdrop-blur-md transition-[padding-left] duration-[280ms] ease-[cubic-bezier(0.77,0,0.175,1)] ${
          collapsed ? 'lg:pl-[72px]' : 'lg:pl-64'
        }`}
      >
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2.5 px-4 sm:px-6 lg:h-16">
          {/* Mobile / Tablet brand + visible Menu button */}
          <div className="flex min-w-0 items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka sidebar dan menu lainnya"
              aria-expanded={mobileMenuOpen}
              className={`anim-press relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-xs font-extrabold shadow-xs ${
                isDrawerTabActive
                  ? 'bg-[#f7ca14] text-[#022638]'
                  : 'bg-[#0a3566] text-[#f7ca14] hover:bg-[#022638]'
              }`}
            >
              <PanelLeft className="h-4 w-4" />
              <span>Menu</span>
            </button>
            <button
              type="button"
              onClick={() => onTabChange('home')}
              className="anim-press flex min-w-0 items-center gap-1.5 text-left"
            >
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-white p-0.5">
                <img src="/logo-unnes-emblem.png" alt="Logo UNNES" className="h-full w-full object-contain" />
              </div>
              <span className="truncate text-[14px] font-extrabold tracking-[-0.025em] text-[#022638]">Nesstip</span>
            </button>
          </div>

          {/* Desktop toggle button (always visible) + contextual title */}
          <div className="hidden items-center gap-3 lg:flex">
            {onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label={collapsed ? 'Lebarkan sidebar' : 'Perkecil sidebar'}
                className="anim-press inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-[#f8fafc] px-2.5 text-xs font-bold text-[#0a3566] hover:bg-[#eef3f8]"
              >
                {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
                <span>{collapsed ? 'Menu' : 'Ciutkan'}</span>
              </button>
            )}
            <h1 className="text-base font-extrabold tracking-tight text-[#022638]">
              {TAB_TITLES[activeTab] || 'Nesstip'}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span
              title="Pengguna sedang online di Nesstip"
              className="hidden items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 sm:inline-flex"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <span className="num">{Math.max(1, onlineCount)} online</span>
            </span>

            <InstallPwaButton compact />

            {/* Mobile/tablet quick help utilities */}
            <div className="inline-flex items-center gap-0.5 rounded-xl border border-slate-200/80 bg-slate-50/80 p-0.5 lg:hidden">
              {onOpenQna && (
                <button
                  type="button"
                  onClick={onOpenQna}
                  title="Panduan & QnA"
                  aria-label="Buka panduan dan tanya jawab"
                  className="anim-press inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#0a3566] hover:bg-white"
                >
                  <HelpCircle className="h-4 w-4" />
                </button>
              )}
              <CsSupportButton
                variant="icon"
                className="h-8 w-8 rounded-lg border-0 bg-transparent hover:bg-[#25D366]/15"
              />
            </div>
          </div>
        </div>
      </header>

      {/* Mobile / Tablet Slide-over Menu (Menfess, Admin, Driver, QnA, CS, Keluar) */}
      {mobileMenuOpen && (
        <div
          onClick={(e) => e.target === e.currentTarget && setMobileMenuOpen(false)}
          className="anim-fade fixed inset-0 z-50 flex justify-start bg-[#022638]/45 backdrop-blur-[2px] lg:hidden"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi Nesstip"
            className="anim-slide-drawer-left flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-2xl pb-[env(safe-area-inset-bottom)]"
          >
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-100 px-4">
              <span className="text-sm font-extrabold text-[#022638]">Menu Nesstip</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
              <div className="space-y-1">
                <div className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  Menu Utama
                </div>
                {primaryItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNav(item.id)}
                      className={`anim-press flex h-11 w-full items-center justify-between rounded-xl px-3 text-[13px] font-bold transition-colors ${
                        active
                          ? 'bg-[#0a3566] text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#f7ca14]' : 'text-slate-500'}`} />
                        <span>{item.label}</span>
                      </span>
                      {item.badge > 0 && (
                        <span className="num rounded-full bg-[#f7ca14] px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-[#022638]">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {isAdmin && (
                <div className="space-y-1">
                  <div className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Manajemen
                  </div>
                  <button
                    type="button"
                    onClick={() => handleNav('admin')}
                    className={`anim-press flex h-11 w-full items-center gap-2.5 rounded-xl px-3 text-[13px] font-bold transition-colors ${
                      activeTab === 'admin'
                        ? 'bg-[#0a3566] text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Shield className={`h-4 w-4 shrink-0 ${activeTab === 'admin' ? 'text-[#f7ca14]' : 'text-slate-500'}`} />
                    <span>Panel Admin</span>
                  </button>
                </div>
              )}

              <div className="space-y-1">
                <div className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  Akun &amp; Bantuan
                </div>
                <button
                  type="button"
                  onClick={() => handleNav('profile')}
                  className={`anim-press flex h-11 w-full items-center justify-between rounded-xl px-3 text-[13px] font-bold transition-colors ${
                    activeTab === 'profile'
                      ? 'bg-[#0a3566] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <User className={`h-4 w-4 shrink-0 ${activeTab === 'profile' ? 'text-[#f7ca14]' : 'text-slate-500'}`} />
                    <span>Profil</span>
                  </span>
                  {missingWa && (
                    <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-800">
                      Isi WA
                    </span>
                  )}
                </button>
                {onOpenQna && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenQna();
                    }}
                    className="anim-press flex h-11 w-full items-center gap-2.5 rounded-xl px-3 text-[13px] font-bold text-slate-700 hover:bg-slate-100"
                  >
                    <HelpCircle className="h-4 w-4 shrink-0 text-slate-500" />
                    <span>Panduan &amp; QnA</span>
                  </button>
                )}
                <a
                  href={buildCsWaUrl()}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setMobileMenuOpen(false)}
                  className="anim-press flex h-11 w-full items-center gap-2.5 rounded-xl px-3 text-[13px] font-bold text-[#128C7E] hover:bg-[#25D366]/10"
                >
                  <WhatsAppIcon className="h-4 w-4 shrink-0 text-[#25D366]" />
                  <span>CS WhatsApp</span>
                </a>
              </div>
            </div>

            <div className="shrink-0 border-t border-slate-100 p-3">
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-[#f8fafc] p-2.5">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#0a3566] text-xs font-extrabold text-[#f7ca14]">
                    {profile?.avatar_url ? (
                      <img src={profile.avatar_url} alt={fullName} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                    ) : (
                      fullName.charAt(0).toUpperCase()
                    )}
                  </span>
                  <div className="min-w-0">
                    <span className="block truncate text-xs font-extrabold text-[#022638]">{fullName}</span>
                    <span className="block text-[10px] font-semibold text-slate-500">{roleLabel}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onSignOut();
                  }}
                  title="Keluar"
                  aria-label="Keluar dari akun"
                  className="anim-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile / Tablet Bottom Navigation */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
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
                  <span className="anim-badge-pop absolute right-[22%] top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#f7ca14] px-1 text-[9px] font-extrabold text-[#022638]">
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
