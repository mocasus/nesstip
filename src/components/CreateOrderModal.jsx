import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Bike,
  MapPin,
  Minus,
  Plus,
  QrCode,
  ShoppingBag,
  Wallet,
  X
} from 'lucide-react';
import {
  ANJEM_BASE_FEE,
  calcDistanceKm,
  estimateFeeFromDistance,
  fmtRp,
  JASTIP_BASE_FEE,
  JASTIP_EXTRA_STOP_FEE,
  POPULAR_JASTIP_SPOTS,
  UNNES_SPOTS
} from '../data/unnes';
import { UnnesMapPicker } from './UnnesMapPicker';

export function CreateOrderModal({ open, initialType = 'anjem', initialOrder = null, onClose, onSubmit, onToast }) {
  const [serviceType, setServiceType] = useState(initialType);
  const [activeTarget, setActiveTarget] = useState('pickup');
  const [pickup, setPickup] = useState(UNNES_SPOTS[1]); // FMIPA
  const [dropoff, setDropoff] = useState(UNNES_SPOTS[7]); // Sekaran
  const [note, setNote] = useState('');
  const [itemBudget, setItemBudget] = useState('');
  const [extraStops, setExtraStops] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('qris');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (initialOrder) {
      setServiceType(initialOrder.service_type || initialType);
      const pLat = Number(initialOrder.pickup_lat);
      const pLng = Number(initialOrder.pickup_lng);
      const dLat = Number(initialOrder.dropoff_lat);
      const dLng = Number(initialOrder.dropoff_lng);
      if (Number.isFinite(pLat) && Number.isFinite(pLng) && pLat !== 0) {
        setPickup({
          lat: pLat,
          lng: pLng,
          label: initialOrder.pickup_detail || 'Titik A',
          area: initialOrder.pickup_zone || 'UNNES'
        });
      }
      if (Number.isFinite(dLat) && Number.isFinite(dLng) && dLat !== 0) {
        setDropoff({
          lat: dLat,
          lng: dLng,
          label: initialOrder.dropoff_detail || 'Titik B',
          area: initialOrder.dropoff_zone || 'UNNES'
        });
      }
      const cleanNote = String(initialOrder.item_notes || '').replace(/\s*\(\+\d+\s*tempat beli\)\s*/i, '').trim();
      setNote(cleanNote);
      setItemBudget(initialOrder.item_budget > 0 ? String(initialOrder.item_budget) : '');
      setPaymentMethod(initialOrder.payment_method || 'qris');
      setExtraStops(0);
      setActiveTarget('dropoff');
      setError('');
      return;
    }
    setServiceType(initialType);
    setActiveTarget('pickup');
    setExtraStops(0);
    setError('');
  }, [open, initialType, initialOrder]);

  if (!open) return null;

  const isJastip = serviceType === 'jastip';
  const distanceKm = calcDistanceKm(pickup, dropoff);
  const samePoint = distanceKm === 0;
  const stopsCount = isJastip ? extraStops : 0;
  const serviceFee = estimateFeeFromDistance(serviceType, distanceKm, stopsCount);
  const budget = isJastip
    ? Math.max(0, parseInt(String(itemBudget).replace(/\D/g, '') || '0', 10))
    : 0;
  const totalPrice = serviceFee + budget;

  const handlePickPoint = (target, point) => {
    setError('');
    if (target === 'pickup') {
      setPickup(point);
      setActiveTarget('dropoff');
    } else {
      setDropoff(point);
    }
  };

  const handleSwap = () => {
    setPickup(dropoff);
    setDropoff(pickup);
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      onToast?.('GPS tidak tersedia di browser ini.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const point = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: 'Lokasi GPS saya',
          area: 'GPS'
        };
        handlePickPoint(activeTarget, point);
        onToast?.(`Titik ${activeTarget === 'pickup' ? 'A' : 'B'} diatur ke lokasimu.`);
      },
      () => onToast?.('Izin lokasi ditolak. Geser pin atau ketuk peta.')
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!Number.isFinite(Number(pickup?.lat)) || !Number.isFinite(Number(dropoff?.lat))) {
      setError('Pilih titik A dan B di peta terlebih dahulu.');
      return;
    }
    if (samePoint) {
      setError('Titik jemput (A) dan tujuan (B) terlalu dekat atau sama. Geser salah satu pin.');
      return;
    }
    if (isJastip && !note.trim()) {
      setError('Tuliskan barang atau makanan yang ingin dititipkan.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSubmit({
        service_type: serviceType,
        pickup_zone: pickup.area || 'UNNES',
        pickup_detail: pickup.label || 'Titik A',
        dropoff_zone: dropoff.area || 'UNNES',
        dropoff_detail: dropoff.label || 'Titik B',
        pickup_lat: Number(pickup.lat),
        pickup_lng: Number(pickup.lng),
        dropoff_lat: Number(dropoff.lat),
        dropoff_lng: Number(dropoff.lng),
        distance_km: distanceKm,
        item_notes:
          stopsCount > 0
            ? `${note.trim()} (+${stopsCount} tempat beli)`
            : note.trim(),
        service_fee: serviceFee,
        item_budget: budget,
        total_price: totalPrice,
        payment_method: paymentMethod
      });
      setNote('');
      setItemBudget('');
      setExtraStops(0);
      onClose();
    } catch (err) {
      setError(err?.message || 'Gagal membuat pesanan. Coba ulangi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="anim-fade fixed inset-0 z-50 flex items-end justify-center bg-[#022638]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div className="anim-dialog flex max-h-[94vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div>
            <h2 className="text-base font-extrabold text-[#022638]">
              {initialOrder ? 'Pesan ulang cepat' : 'Buat pesanan'}
            </h2>
            <p className="text-[11px] text-slate-500">
              {initialOrder ? 'Rute sebelumnya otomatis terisi, tinggal cek & kirim' : 'Pilih layanan, atur titik, lalu kirim'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="anim-press flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-4 sm:p-5">
          {/* 1. Service Toggle with clear starting reference prices */}
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#f1f4f8] p-1">
            <button
              type="button"
              onClick={() => { setServiceType('anjem'); setError(''); }}
              className={`anim-press flex flex-col items-center justify-center rounded-xl px-3 py-2 text-center ${
                !isJastip ? 'bg-[#0a3566] text-white shadow-sm' : 'text-slate-600'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-sm font-extrabold">
                <Bike className={`h-4 w-4 ${!isJastip ? 'text-[#f7ca14]' : ''}`} /> Anjem
              </span>
              <span className={`num text-[10px] font-semibold ${!isJastip ? 'text-blue-100' : 'text-slate-500'}`}>
                Mulai {fmtRp(ANJEM_BASE_FEE)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => { setServiceType('jastip'); setError(''); }}
              className={`anim-press flex flex-col items-center justify-center rounded-xl px-3 py-2 text-center ${
                isJastip ? 'bg-[#f7ca14] text-[#022638] shadow-sm' : 'text-slate-600'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-sm font-extrabold">
                <ShoppingBag className="h-4 w-4" /> Jastip
              </span>
              <span className={`num text-[10px] font-semibold ${isJastip ? 'text-[#022638]/75' : 'text-slate-500'}`}>
                Mulai {fmtRp(JASTIP_BASE_FEE)}
              </span>
            </button>
          </div>

          {/* 2. Route Map (draggable pins, smooth no-jump camera) */}
          <div className="space-y-2.5">
            <UnnesMapPicker
              pickup={pickup}
              dropoff={dropoff}
              activeTarget={activeTarget}
              onPickPoint={handlePickPoint}
              onUseGps={handleUseGps}
              height={220}
            />

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveTarget('pickup')}
                className={`anim-press min-w-0 rounded-xl border px-3 py-2 text-left ${
                  activeTarget === 'pickup'
                    ? 'border-[#0a3566] bg-[#e9eff6]'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <span className="block text-[10px] font-bold text-[#0a3566]">
                  A · {isJastip ? 'Beli di' : 'Jemput'}
                </span>
                <span className="block truncate text-xs font-bold text-[#022638]">{pickup?.label}</span>
              </button>

              <button
                type="button"
                onClick={handleSwap}
                title="Tukar titik A dan B"
                aria-label="Tukar titik jemput dan tujuan"
                className="anim-press flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-[#0a3566] hover:bg-[#e9eff6]"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setActiveTarget('dropoff')}
                className={`anim-press min-w-0 rounded-xl border px-3 py-2 text-left ${
                  activeTarget === 'dropoff'
                    ? 'border-[#d4a400] bg-[#fff9db]'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <span className="block text-[10px] font-bold text-[#9a7200]">B · Antar ke</span>
                <span className="block truncate text-xs font-bold text-[#022638]">{dropoff?.label}</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {UNNES_SPOTS.slice(0, 8).map((spot) => (
                <button
                  key={spot.id}
                  type="button"
                  onClick={() => handlePickPoint(activeTarget, spot)}
                  className="anim-press rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#0a3566] hover:bg-[#e9eff6]"
                >
                  {spot.label}
                </button>
              ))}
            </div>
          </div>

          {/* 3. Details (minimal, context-aware) */}
          {isJastip ? (
            <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-[#f8fafc] p-3">
              <div className="flex flex-wrap gap-1.5">
                {POPULAR_JASTIP_SPOTS.map((spot) => (
                  <button
                    key={spot}
                    type="button"
                    onClick={() => setPickup((prev) => ({ ...prev, label: spot }))}
                    className="anim-press rounded-full bg-[#fff6cf] px-2.5 py-1 text-[11px] font-bold text-[#755800]"
                  >
                    {spot}
                  </button>
                ))}
              </div>
              <input
                required
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Titipan: contoh Gacoan Lv 2 + Es Teklek"
                className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[#0a3566]"
              />
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  inputMode="numeric"
                  value={itemBudget}
                  onChange={(e) => setItemBudget(e.target.value.replace(/\D/g, '').slice(0, 7))}
                  placeholder="Perkiraan harga barang (Rp)"
                  className="num h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[#0a3566]"
                />
                <div className="flex h-10 items-center justify-between rounded-xl border border-slate-300 bg-white px-3 text-xs">
                  <span className="font-bold text-[#022638]">
                    + Tempat <span className="font-semibold text-[#9a7200]">(2rb)</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Kurangi tambahan tempat"
                      onClick={() => setExtraStops((v) => Math.max(0, v - 1))}
                      className="anim-press flex h-6 w-6 items-center justify-center rounded-md border border-slate-300 text-[#022638]"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="num w-3 text-center font-extrabold text-[#0a3566]">{extraStops}</span>
                    <button
                      type="button"
                      aria-label="Tambah tempat"
                      onClick={() => setExtraStops((v) => Math.min(5, v + 1))}
                      className="anim-press flex h-6 w-6 items-center justify-center rounded-md bg-[#0a3566] text-[#f7ca14]"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
              {extraStops > 0 && (
                <p className="text-[11px] font-medium text-[#755800]">
                  Tambahan {extraStops} tempat beli: +{fmtRp(extraStops * JASTIP_EXTRA_STOP_FEE)}
                </p>
              )}
            </div>
          ) : (
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Catatan opsional (contoh: bawa helm 1, jaket hitam)"
              className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm outline-none focus:border-[#0a3566]"
            />
          )}

          {/* 4. Payment Method */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPaymentMethod('qris')}
              className={`anim-press inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-bold ${
                paymentMethod === 'qris'
                  ? 'border-[#0a3566] bg-[#e9eff6] text-[#0a3566]'
                  : 'border-slate-200 text-slate-600'
              }`}
            >
              <QrCode className="h-4 w-4" /> QRIS Dinamis
            </button>
            <button
              type="button"
              onClick={() => setPaymentMethod('cod')}
              className={`anim-press inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-bold ${
                paymentMethod === 'cod'
                  ? 'border-[#0a3566] bg-[#e9eff6] text-[#0a3566]'
                  : 'border-slate-200 text-slate-600'
              }`}
            >
              <Wallet className="h-4 w-4" /> Tunai (COD)
            </button>
          </div>

          {/* 5. Transparent Breakdown */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span>
              Jasa acuan <strong className="num text-[#022638]">{fmtRp(serviceFee)}</strong>
              {budget > 0 && <> + barang <strong className="num text-[#022638]">{fmtRp(budget)}</strong></>}
            </span>
            <span className="text-[11px] text-slate-400">Bisa nego dengan driver</span>
          </div>

          {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}

          <button
            type="submit"
            disabled={busy || samePoint}
            className="anim-press flex h-13 w-full items-center justify-between rounded-2xl bg-[#0a3566] px-5 text-sm font-extrabold text-white shadow-lg shadow-[#0a3566]/20 hover:bg-[#022638] disabled:opacity-50"
          >
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#f7ca14]">
              <MapPin className="h-3.5 w-3.5" /> {samePoint ? '—' : `${distanceKm} km`}
            </span>
            <span>{busy ? 'Mengirim...' : 'Pesan sekarang'}</span>
            <span className="num text-base font-extrabold">{fmtRp(totalPrice)}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
