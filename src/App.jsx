import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bike,
  CheckCircle2,
  ClipboardList,
  MapPin,
  ShoppingBag,
  Star
} from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { CreateOrderModal } from './components/CreateOrderModal';
import { DriverPanel } from './components/DriverPanel';
import { LandingView } from './components/LandingView';
import { Navbar } from './components/Navbar';
import { OrderDetailModal } from './components/OrderDetailModal';
import { ProfilePanel } from './components/ProfilePanel';
import { DEFAULT_ZONES, fmtDateRelative, fmtRp, ORDER_STATUS_META, PAYMENT_STATUS_META } from './data/unnes';
import {
  createOrder,
  fetchInitialData,
  getOrCreateProfile,
  loadDemoState,
  signInWithGoogle,
  signOutAccount,
  updateOrder,
  updateProfile,
  updateZone
} from './lib/nesstipApi';
import { isSupabaseConfigured, supabase } from './lib/supabase';

export function App() {
  const [authReady, setAuthReady] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginErr, setLoginErr] = useState('');
  const [profile, setProfile] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [zones, setZones] = useState(DEFAULT_ZONES);
  const [orders, setOrders] = useState([]);
  const [activeTab, setActiveTab] = useState('home');
  const [createOpen, setCreateOpen] = useState(false);
  const [createType, setCreateType] = useState('anjem');
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);

  const showToast = useCallback((msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2800);
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const data = await fetchInitialData();
      if (data.zones?.length) setZones(data.zones);
      setOrders(data.orders || []);
      setProfiles(data.profiles || []);
      setProfile((prev) => {
        if (!prev) return prev;
        const fresh = (data.profiles || []).find((p) => p.id === prev.id);
        return fresh || prev;
      });
    } catch {
      // ignore transient error
    }
  }, []);

  // Auth boot (Supabase Google OAuth OR Demo Ready)
  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthReady(true);
      return undefined;
    }

    let mounted = true;
    const syncSession = async (session) => {
      if (!mounted) return;
      if (session?.user) {
        try {
          const prof = await getOrCreateProfile(session.user);
          if (mounted) {
            setProfile(prof);
            await refreshData();
          }
        } catch (err) {
          if (mounted) setLoginErr(err?.message || 'Gagal memuat profil.');
        }
      } else {
        setProfile(null);
      }
      if (mounted) setAuthReady(true);
    };

    supabase.auth.getSession().then(({ data }) => syncSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      syncSession(session);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [refreshData]);

  // Realtime sync for orders & profiles when Supabase configured
  useEffect(() => {
    if (!isSupabaseConfigured || !profile) return undefined;
    const channel = supabase
      .channel('nesstip-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (payload) => {
        if (payload.eventType === 'DELETE' && payload.old?.id) {
          setOrders((prev) => prev.filter((o) => o.id !== payload.old.id));
          return;
        }
        const row = payload.new;
        if (!row?.id) return;
        setOrders((prev) => {
          const exists = prev.some((o) => o.id === row.id);
          return exists ? prev.map((o) => (o.id === row.id ? row : o)) : [row, ...prev];
        });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, (payload) => {
        const row = payload.new;
        if (!row?.id) return;
        setProfiles((prev) => {
          const exists = prev.some((p) => p.id === row.id);
          return exists ? prev.map((p) => (p.id === row.id ? row : p)) : [row, ...prev];
        });
        setProfile((cur) => (cur && cur.id === row.id ? row : cur));
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile?.id]);

  const handleGoogleLogin = async () => {
    setLoginBusy(true);
    setLoginErr('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setLoginErr(err?.message || 'Gagal membuka login Google.');
      setLoginBusy(false);
    }
  };

  const handleEnterDemo = async () => {
    const demo = loadDemoState();
    setZones(demo.zones);
    setOrders(demo.orders);
    setProfiles(demo.profiles);
    setProfile(demo.profiles[0]);
    setActiveTab('home');
    showToast('Masuk Mode Demo Interaktif! Coba ganti role di kanan atas.');
  };

  const handleSwitchDemoRole = (profileId) => {
    const next = profiles.find((p) => p.id === profileId);
    if (!next) return;
    setProfile(next);
    if (next.role === 'admin') setActiveTab('admin');
    else if (next.driver_status === 'approved') setActiveTab('driver');
    else setActiveTab('home');
    showToast(`Beralih ke akun demo: ${next.full_name}`);
  };

  const handleSignOut = async () => {
    if (isSupabaseConfigured) await signOutAccount();
    setProfile(null);
    setSelectedOrderId(null);
    setActiveTab('home');
  };

  const handleCreateOrder = async (payload) => {
    const created = await createOrder({
      ...payload,
      customer_id: profile.id,
      customer_name: profile.full_name,
      customer_avatar: profile.avatar_url || '',
      driver_id: null,
      driver_name: '',
      driver_qris_url: ''
    });
    setOrders((prev) => [created, ...prev.filter((o) => o.id !== created.id)]);
    setSelectedOrderId(created.id);
    showToast('Pesanan dibuat! Menunggu driver UNNES mengambil.');
  };

  const handleUpdateOrder = async (orderId, patch) => {
    const updated = await updateOrder(orderId, patch);
    if (updated) {
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
    }
    return updated;
  };

  const handleUpdateProfile = async (profileId, patch) => {
    const updated = await updateProfile(profileId, patch);
    if (updated) {
      setProfiles((prev) => prev.map((p) => (p.id === profileId ? updated : p)));
      setProfile((cur) => (cur && cur.id === profileId ? updated : cur));
    }
    return updated;
  };

  const handleUpdateZone = async (zoneId, patch) => {
    const updated = await updateZone(zoneId, patch);
    if (updated) {
      setZones((prev) => prev.map((z) => (z.id === zoneId ? updated : z)));
      showToast(`Tarif zona ${updated.area_group} diperbarui`);
    }
  };

  const handleAcceptOrder = async (order) => {
    await handleUpdateOrder(order.id, {
      driver_id: profile.id,
      driver_name: profile.full_name,
      driver_qris_url: profile.qris_url || '',
      status: 'accepted'
    });
    setSelectedOrderId(order.id);
    showToast(`Berhasil mengambil order dari ${order.customer_name}!`);
  };

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) || null,
    [orders, selectedOrderId]
  );

  const myOrders = useMemo(
    () => orders.filter((o) => o.customer_id === profile?.id),
    [orders, profile?.id]
  );

  const openOrderCount = useMemo(
    () => orders.filter((o) => o.status === 'open').length,
    [orders]
  );

  const activeDrivers = useMemo(
    () => profiles.filter((p) => p.driver_status === 'approved' && p.role !== 'admin'),
    [profiles]
  );

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f7f4]">
        <div className="text-sm font-bold text-[#0f5c4d]">Memuat Nesstip...</div>
      </div>
    );
  }

  if (!profile) {
    return (
      <LandingView
        onGoogleLogin={handleGoogleLogin}
        onDemoEnter={handleEnterDemo}
        busy={loginBusy}
        error={loginErr}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#f6f7f4] pb-24 md:pb-12">
      <Navbar
        profile={profile}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onSignOut={handleSignOut}
        demoMode={!isSupabaseConfigured}
        onSwitchDemoRole={handleSwitchDemoRole}
        openCount={openOrderCount}
      />

      <main className="mx-auto max-w-6xl px-4 pt-6">
        {activeTab === 'home' && (
          <div className="space-y-6 animate-fade-up">
            {/* Hero CTA */}
            <section className="overflow-hidden rounded-3xl bg-[#0f5c4d] p-6 text-white shadow-lg shadow-[#0f5c4d]/15 sm:p-8">
              <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
                <div className="space-y-2 max-w-xl">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-200">
                    Halo, {profile.full_name} 👋
                  </p>
                  <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                    Mau dijemput atau nitip apa di sekitar UNNES hari ini?
                  </h1>
                  <p className="text-sm text-emerald-100/90">
                    {activeDrivers.length} driver/jastiper terverifikasi siap bantu area Sekaran, Banaran, Patemon, &amp; Fakultas.
                  </p>
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => { setCreateType('anjem'); setCreateOpen(true); }}
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-white px-5 text-sm font-extrabold text-[#0f5c4d] shadow-sm transition-transform hover:bg-emerald-50 active:scale-[0.98]"
                  >
                    <Bike className="h-4 w-4" /> Pesan Anjem
                  </button>
                  <button
                    type="button"
                    onClick={() => { setCreateType('jastip'); setCreateOpen(true); }}
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#e89d1e] px-5 text-sm font-extrabold text-white shadow-sm transition-transform hover:bg-amber-600 active:scale-[0.98]"
                  >
                    <ShoppingBag className="h-4 w-4" /> Pesan Jastip
                  </button>
                </div>
              </div>
            </section>

            {/* Zone fare overview */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-[#14201d]">Estimasi Tarif Zona UNNES</h2>
                <span className="text-xs font-medium text-stone-500">Update real-time oleh admin</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {zones.slice(0, 4).map((z) => (
                  <div key={z.id} className="rounded-2xl border border-stone-200 bg-white p-4">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#0f5c4d]">
                      <MapPin className="h-3.5 w-3.5" /> {z.area_group}
                    </div>
                    <p className="mt-1 line-clamp-1 text-sm font-bold text-[#14201d]">{z.name}</p>
                    <div className="mt-2.5 flex items-center justify-between text-xs text-stone-500">
                      <span>Anjem <strong className="num text-[#14201d]">{fmtRp(z.base_fare)}</strong></span>
                      <span>Jastip <strong className="num text-[#e89d1e]">{fmtRp(z.jastip_fee)}</strong></span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Active orders preview */}
            <section className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-extrabold">Pesanan Terbaru Kamu</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#0f5c4d]"
                  >
                    Lihat semua <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {myOrders.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-500">
                    <ClipboardList className="mx-auto mb-2 h-7 w-7 text-stone-300" />
                    Belum ada pesanan. Yuk pesan Anjem atau Jastip pertamamu!
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {myOrders.slice(0, 3).map((o) => {
                      const st = ORDER_STATUS_META[o.status] || ORDER_STATUS_META.open;
                      const pm = PAYMENT_STATUS_META[o.payment_status] || PAYMENT_STATUS_META.unpaid;
                      return (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => setSelectedOrderId(o.id)}
                          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 text-left transition-colors hover:border-[#0f5c4d]"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${st.color}`}>{st.short}</span>
                              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${pm.color}`}>{pm.label}</span>
                            </div>
                            <p className="truncate text-sm font-extrabold">{o.pickup_detail} → {o.dropoff_detail}</p>
                            <p className="text-xs text-stone-500">{fmtDateRelative(o.created_at)}{o.driver_name ? ` · ${o.driver_name}` : ''}</p>
                          </div>
                          <div className="shrink-0 text-right">
                            <div className="num text-sm font-extrabold text-[#0f5c4d]">{fmtRp(o.total_price)}</div>
                            <span className="text-[11px] font-semibold text-stone-400">Buka chat →</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Verified Drivers */}
              <div className="space-y-3">
                <h2 className="text-base font-extrabold">Driver &amp; Jastiper Aktif</h2>
                <div className="space-y-2.5">
                  {activeDrivers.length === 0 ? (
                    <div className="rounded-2xl border border-stone-200 bg-white p-5 text-xs text-stone-500">
                      Belum ada driver aktif. Mau cari uang jajan? Daftar lewat tab <strong>Profil</strong>!
                    </div>
                  ) : (
                    activeDrivers.slice(0, 4).map((d) => (
                      <div key={d.id} className="flex items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-3.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e7f3ef] text-sm font-extrabold text-[#0f5c4d]">
                            {(d.full_name || 'D').charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 text-sm font-bold truncate">
                              {d.full_name}
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0f5c4d]" />
                            </div>
                            <p className="truncate text-xs text-stone-500">{d.vehicle_info || d.bio || 'Driver UNNES'}</p>
                          </div>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                          <Star className="h-3 w-3 fill-[#e89d1e] text-[#e89d1e]" />
                          {Number(d.rating_avg || 5).toFixed(1)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'orders' && (
          <div className="space-y-4 animate-fade-up">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold">Pesanan Saya ({myOrders.length})</h2>
              <button
                type="button"
                onClick={() => { setCreateType('anjem'); setCreateOpen(true); }}
                className="h-9 rounded-xl bg-[#0f5c4d] px-3.5 text-xs font-bold text-white"
              >
                + Order Baru
              </button>
            </div>
            {myOrders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-500">
                Belum ada riwayat pesanan.
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {myOrders.map((o) => {
                  const st = ORDER_STATUS_META[o.status] || ORDER_STATUS_META.open;
                  const pm = PAYMENT_STATUS_META[o.payment_status] || PAYMENT_STATUS_META.unpaid;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => setSelectedOrderId(o.id)}
                      className="rounded-2xl border border-stone-200 bg-white p-4 text-left hover:border-[#0f5c4d]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${st.color}`}>{st.label}</span>
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${pm.color}`}>{pm.label}</span>
                      </div>
                      <p className="mt-2 truncate text-sm font-extrabold">{o.pickup_detail} → {o.dropoff_detail}</p>
                      <div className="mt-2 flex items-center justify-between text-xs text-stone-500">
                        <span>{fmtDateRelative(o.created_at)}</span>
                        <strong className="num text-sm text-[#0f5c4d]">{fmtRp(o.total_price)}</strong>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'driver' && (
          <DriverPanel
            profile={profile}
            orders={orders}
            onSelectOrder={(o) => setSelectedOrderId(o.id)}
            onAcceptOrder={handleAcceptOrder}
          />
        )}

        {activeTab === 'admin' && (
          <AdminPanel
            profiles={profiles}
            zones={zones}
            orders={orders}
            onUpdateProfile={handleUpdateProfile}
            onUpdateZone={handleUpdateZone}
            onSelectOrder={(o) => setSelectedOrderId(o.id)}
          />
        )}

        {activeTab === 'profile' && (
          <ProfilePanel
            profile={profile}
            onUpdateProfile={handleUpdateProfile}
            onToast={showToast}
          />
        )}
      </main>

      <CreateOrderModal
        open={createOpen}
        initialType={createType}
        zones={zones}
        onClose={() => setCreateOpen(false)}
        onSubmit={handleCreateOrder}
      />

      <OrderDetailModal
        order={selectedOrder}
        profile={profile}
        onClose={() => setSelectedOrderId(null)}
        onUpdateOrder={handleUpdateOrder}
        onToast={showToast}
      />

      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#14201d] px-4 py-2.5 text-xs font-bold text-white shadow-xl md:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}
export default App;
