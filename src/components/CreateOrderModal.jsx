import { useEffect, useState } from 'react';
import { Bike, MapPin, Minus, Plus, QrCode, ShoppingBag, Wallet, X } from 'lucide-react';
import {
  calcDistanceKm,
  estimateFeeFromDistance,
  fmtRp,
  JASTIP_EXTRA_STOP_FEE,
  POPULAR_JASTIP_SPOTS,
  UNNES_SPOTS
} from '../data/unnes';
import { UnnesMapPicker } from './UnnesMapPicker';

export function CreateOrderModal({ open, initialType = 'anjem', onClose, onSubmit, onToast }) {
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
    if (open) {
      setServiceType(initialType);
      setActiveTarget('pickup');
      setExtraStops(0);
      setError('');
    }
  }, [open, initialType]);

  if (!open) return null;

  const distanceKm = calcDistanceKm(pickup, dropoff);
  const stopsCount = serviceType === 'jastip' ? extraStops : 0;
  const serviceFee = estimateFeeFromDistance(serviceType, distanceKm, stopsCount);
  const budget = serviceType === 'jastip' ? Math.max(0, parseInt(String(itemBudget).replace(/\D/g, '') || '0', 10)) : 0;
  const totalPrice = serviceFee + budget;

  const handlePickPoint = (target, point) => {
    if (target === 'pickup') {
      setPickup(point);
      setActiveTarget('dropoff');
    } else {
      setDropoff(point);
    }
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
      () => onToast?.('Izin lokasi ditolak. Ketuk peta untuk memilih titik.')
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!pickup?.lat || !dropoff?.lat) {
      setError('Pilih titik jemput dan tujuan di peta dulu.');
      return;
    }
    if (serviceType === 'jastip' && !note.trim()) {
      setError('Tuliskan barang/makanan yang mau dititipkan.');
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
        pickup_lat: pickup.lat,
        pickup_lng: pickup.lng,
        dropoff_lat: dropoff.lat,
        dropoff_lng: dropoff.lng,
        distance_km: distanceKm,
        item_notes:
          stopsCount > 0
            ? `${note.trim()} [Tambahan +${stopsCount} tempat beli]`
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
      setError(err?.message || 'Gagal membuat pesanan.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="anim-fade fixed inset-0 z-50 flex items-end justify-center bg-[#022638]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div className="anim-dialog flex max-h-[94vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <h2 className="text-base font-extrabold text-[#022638]">Pesan cepat</h2>
          <button
            type="button"
            onClick={onClose}
            className="anim-press flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 overflow-y-auto p-4 sm:p-5">
          {/* Step 1: Toggle service */}
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#eef2f6] p-1">
            <button
              type="button"
              onClick={() => setServiceType('anjem')}
              className={`anim-press inline-flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-extrabold ${
                serviceType === 'anjem' ? 'bg-[#0a3566] text-white shadow-sm' : 'text-slate-600'
              }`}
            >
              <Bike className={`h-4 w-4 ${serviceType === 'anjem' ? 'text-[#f7ca14]' : ''}`} /> Anjem
            </button>
            <button
              type="button"
              onClick={() => setServiceType('jastip')}
              className={`anim-press inline-flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-extrabold ${
                serviceType === 'jastip' ? 'bg-[#f7ca14] text-[#022638] shadow-sm' : 'text-slate-600'
              }`}
            >
              <ShoppingBag className="h-4 w-4" /> Jastip
            </button>
          </div>

          {/* Step 2: Interactive UNNES Map */}
          <UnnesMapPicker
            pickup={pickup}
            dropoff={dropoff}
            activeTarget={activeTarget}
            onPickPoint={handlePickPoint}
            onUseGps={handleUseGps}
            height={210}
          />

          {/* Compact A / B selectors */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setActiveTarget('pickup')}
              className={`anim-press rounded-2xl border p-2.5 text-left ${
                activeTarget === 'pickup'
                  ? 'border-[#0a3566] bg-[#e9eff6]'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <span className="text-[10px] font-extrabold text-[#0a3566]">
                A · {serviceType === 'anjem' ? 'Jemput' : 'Beli di'}
              </span>
              <div className="truncate text-xs font-bold text-[#022638]">{pickup?.label}</div>
            </button>
            <button
              type="button"
              onClick={() => setActiveTarget('dropoff')}
              className={`anim-press rounded-2xl border p-2.5 text-left ${
                activeTarget === 'dropoff'
                  ? 'border-[#e0b208] bg-[#fff9db]'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <span className="text-[10px] font-extrabold text-[#9a7200]">B · Antar ke</span>
              <div className="truncate text-xs font-bold text-[#022638]">{dropoff?.label}</div>
            </button>
          </div>

          {/* Quick campus spot chips */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {UNNES_SPOTS.slice(0, 9).map((spot) => (
              <button
                key={spot.id}
                type="button"
                onClick={() => handlePickPoint(activeTarget, spot)}
                className="anim-press shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-[#333333] hover:border-[#0a3566] hover:bg-[#e9eff6]"
              >
                {spot.label}
              </button>
            ))}
          </div>

          {/* Step 3: Simple note & budget */}
          {serviceType === 'jastip' ? (
            <div className="space-y-2">
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {POPULAR_JASTIP_SPOTS.map((spot) => (
                  <button
                    key={spot}
                    type="button"
                    onClick={() => setPickup((prev) => ({ ...prev, label: spot }))}
                    className="shrink-0 rounded-full bg-[#fff6cf] px-2.5 py-1 text-[11px] font-bold text-[#755800]"
                  >
                    {spot}
                  </button>
                ))}
              </div>
              <div className="grid gap-2 sm:grid-cols-[1.5fr_0.8fr]">
                <input
                  required
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Mau nitip apa? (cth: Gacoan Lv 2 + Es Teklek)"
                  className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[#0a3566]"
                />
                <input
                  inputMode="numeric"
                  value={itemBudget}
                  onChange={(e) => setItemBudget(e.target.value.replace(/\D/g, '').slice(0, 7))}
                  placeholder="Harga barang (Rp)"
                  className="num h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[#0a3566]"
                />
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-[#fffdf2] px-3 py-2 text-xs">
                <div>
                  <span className="font-bold text-[#022638]">Tambah tempat beli</span>
                  <span className="ml-1.5 text-[11px] font-semibold text-[#755800]">+{fmtRp(JASTIP_EXTRA_STOP_FEE)}/tempat</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Kurangi tambahan tempat"
                    onClick={() => setExtraStops((v) => Math.max(0, v - 1))}
                    className="anim-press flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300 bg-white text-[#022638]"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="num w-4 text-center font-extrabold text-[#0a3566]">{extraStops}</span>
                  <button
                    type="button"
                    aria-label="Tambah tempat"
                    onClick={() => setExtraStops((v) => Math.min(5, v + 1))}
                    className="anim-press flex h-7 w-7 items-center justify-center rounded-lg bg-[#0a3566] text-[#f7ca14]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Catatan opsional (cth: bawa helm 1, jaket hitam)"
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[#0a3566]"
            />
          )}

          {/* Payment toggle */}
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
              <Wallet className="h-4 w-4" /> Bayar di tempat
            </button>
          </div>

          {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}

          <p className="text-center text-[11px] font-medium text-slate-500">
            Nominal jasa {fmtRp(serviceFee)} hanya <strong>acuan awal</strong> — harga akhir bebas disepakati dengan driver lewat chat.
          </p>

          {/* Clear Summary CTA */}
          <button
            type="submit"
            disabled={busy}
            className="anim-press flex h-13 w-full items-center justify-between rounded-2xl bg-[#0a3566] px-5 text-sm font-extrabold text-white shadow-lg shadow-[#0a3566]/20 hover:bg-[#022638] disabled:opacity-60"
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#f7ca14]">
              <MapPin className="h-3.5 w-3.5" /> {distanceKm} km
            </span>
            <span>{busy ? 'Mengirim...' : 'Pesan sekarang'}</span>
            <span className="num text-base font-extrabold">{fmtRp(totalPrice)}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
