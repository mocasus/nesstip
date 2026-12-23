import { Bike, ClipboardList, LogOut, Shield, ShoppingBag, User } from 'lucide-react';

export function Navbar({ profile, activeTab, onTabChange, onSignOut, demoMode, onSwitchDemoRole, openCount = 0 }) {
  const isDriver = profile?.driver_status === 'approved' || profile?.role === 'admin';
  const isAdmin = profile?.role === 'admin';

  const navItems = [
    { id: 'home', label: 'Beranda', icon: ShoppingBag },
    { id: 'orders', label: 'Pesanan', icon: ClipboardList },
    ...(isDriver ? [{ id: 'driver', label: 'Driver', icon: Bike, badge: openCount }] : []),
    ...(isAdmin ? [{ id: 'admin', label: 'Admin', icon: Shield }] : []),
    { id: 'profile', label: 'Profil', icon: User }
  ];

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <button
            type="button"
            onClick={() => onTabChange('home')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0f5c4d] text-white shadow-sm">
              <span className="text-base font-extrabold tracking-tight">N</span>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-base font-extrabold tracking-tight text-[#14201d]">Nesstip</span>
                <span className="rounded-full bg-[#e7f3ef] px-2 py-0.5 text-[10px] font-bold text-[#0f5c4d]">
                  UNNES
                </span>
              </div>
              <p className="hidden text-[11px] font-medium text-stone-500 sm:block">
                Anjem &amp; Jastip Sekaran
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
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-[#0f5c4d] text-white'
                      : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                  {item.badge > 0 && (
                    <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${active ? 'bg-[#e89d1e] text-white' : 'bg-amber-100 text-amber-800'}`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {demoMode && (
              <select
                aria-label="Ganti akun demo"
                value={profile?.id || ''}
                onChange={(e) => onSwitchDemoRole?.(e.target.value)}
                className="h-9 rounded-xl border border-amber-300 bg-amber-50 px-2.5 text-xs font-bold text-amber-900 outline-none"
              >
                <option value="demo-customer">Demo: Customer</option>
                <option value="demo-driver">Demo: Driver</option>
                <option value="demo-admin">Demo: Admin</option>
              </select>
            )}

            <button
              type="button"
              onClick={onSignOut}
              title="Keluar"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Nav */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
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
                  active ? 'text-[#0f5c4d]' : 'text-stone-500'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
                {item.badge > 0 && (
                  <span className="absolute right-[22%] top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#e89d1e] px-1 text-[9px] font-extrabold text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
