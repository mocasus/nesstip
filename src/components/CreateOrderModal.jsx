import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Bike,
  Map,
  MapPin,
  Minus,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  Type,
  Wallet,
  X
} from 'lucide-react';
import {
  ANJEM_BASE_FEE,
  calcDistanceKm,
  DEFAULT_ZONES,
  estimateFeeFromDistance,
  fmtRp,
  geocodeUnnesPlace,
  getZoneFee,
  JASTIP_BASE_FEE,
  JASTIP_EXTRA_STOP_FEE,
  POPULAR_JASTIP_SPOTS,
  UNNES_SPOTS
} from '../data/unnes';
import { UnnesMapPicker } from './UnnesMapPicker';

export function CreateOrderModal({
  open,
  initialType = 'anjem',
  initialOrder = null,
  zones = DEFAULT_ZONES,
  onClose,
  onSubmit,
  onToast
}) {
  const zoneList = Array.isArray(zones) && zones.length ? zones : DEFAULT_ZONES;
  const [serviceType, setServiceType] = useState(initialType);
  const [mode, setMode] = useState('manual'); // 'manual' | 'map'
  const [zoneId, setZoneId] = useState(zoneList[0]?.id || 'kampus');
  const [pickupText, setPickupText] = useState('');
  const [dropoffText, setDropoffText] = useState('');
  const [searchingTarget, setSearchingTarget] = useState('');

  const [activeTarget, setActiveTarget] = useState('pickup');
  const [pickup, setPickup] = useState(UNNES_SPOTS[1]); // FMIPA
  const [dropoff, setDropoff] = useState(UNNES_SPOTS[7]); // Sekaran
  const [geocodedPickup, setGeocodedPickup] = useState(null);
  const [geocodedDropoff, setGeocodedDropoff] = useState(null);

  const [note, setNote] = useState('');
  const [itemBudget, setItemBudget] = useState('');
  const [extraStops, setExtraStops] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('qris');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setExtraStops(0);
    if (initialOrder) {
      setServiceType(initialOrder.service_type || initialType);
      setPickupText(initialOrder.pickup_detail || '');
      setDropoffText(initialOrder.dropoff_detail || '');
      const pLat = Number(initialOrder.pickup_lat);
      const pLng = Number(initialOrder.pickup_lng);
      const dLat = Number(initialOrder.dropoff_lat);
      const dLng = Number(initialOrder.dropoff_lng);
      const hasCoords = Number.isFinite(pLat) && pLat !== 0 && Number.isFinite(dLat) && dLat !== 0;
      if (hasCoords) {
        const pObj = { lat: pLat, lng: pLng, label: initialOrder.pickup_detail || 'Titik A', area: initialOrder.pickup_zone || 'UNNES' };
        const dObj = { lat: dLat, lng: dLng, label: initialOrder.dropoff_detail || 'Titik B', area: initialOrder.dropoff_zone || 'UNNES' };
        setPickup(pObj);
        setDropoff(dObj);
        setGeocodedPickup(pObj);
        setGeocodedDropoff(dObj);
        setMode('map');
      } else {
        setGeocodedPickup(null);
        setGeocodedDropoff(null);
        setMode('manual');
      }
      const cleanNote = String(initialOrder.item_notes || '').replace(/\s*\(\+\d+\s*tempat beli\)\s*/i, '').trim();
      setNote(cleanNote);
      setItemBudget(initialOrder.item_budget > 0 ? String(initialOrder.item_budget) : '');
      setPaymentMethod(initialOrder.payment_method || 'qris');
      setActiveTarget('dropoff');
      return;
    }
    setServiceType(initialType);
    setMode('manual');
    setGeocodedPickup(null);
    setGeocodedDropoff(null);
    setActiveTarget('pickup');
  }, [open, initialType, initialOrder]);

  if (!open) return null;

  const isJastip = serviceType === 'jastip';
  const stopsCount = isJastip ? extraStops : 0;

  const effectivePickup = mode === 'map' ? pickup : geocodedPickup;
  const effectiveDropoff = mode === 'map' ? dropoff : geocodedDropoff;
  const distanceKm =
    effectivePickup?.lat && effectiveDropoff?.lat
      ? calcDistanceKm(effectivePickup, effectiveDropoff)
      : 0;
  const sameMapPoint = mode === 'map' && distanceKm === 0;

  const serviceFee =
    mode === 'map' && distanceKm > 0
      ? estimateFeeFromDistance(serviceType, distanceKm, stopsCount)
      : getZoneFee(zoneList, zoneId, serviceType, stopsCount);

  const budget = isJastip
    ? Math.max(0, parseInt(String(itemBudget).replace(/\D/g, '') || '0', 10))
    : 0;
  const totalPrice = serviceFee + budget;
  const selectedZone = zoneList.find((z) => z.id === zoneId) || zoneList[0];

  const handlePickPoint = (target, point) => {
    setError('');
    if (target === 'pickup') {
      setPickup(point);
      setPickupText(point.label || '');
      setGeocodedPickup(point);
      setActiveTarget('dropoff');
    } else {
      setDropoff(point);
      setDropoffText(point.label || '');
      setGeocodedDropoff(point);
    }
  };

  const handleSwap = () => {
    if (mode === 'map') {
      const oldP = pickup;
      setPickup(dropoff);
      setDropoff(oldP);
    } else {
      const oldT = pickupText;
      setPickupText(dropoffText);
      setDropoffText(oldT);
      const oldG = geocodedPickup;
      setGeocodedPickup(geocodedDropoff);
      setGeocodedDropoff(oldG);
    }
  };

  const handleFindOnMap = async (target) => {
    const query = target === 'pickup' ? pickupText : dropoffText;
    if (query.trim().length < 3) {
      onToast?.('Ketik minimal 3 huruf nama tempat dulu.');
      return;
    }
    setSearchingTarget(target);
    try {
      const found = await geocodeUnnesPlace(query);
      if (found) {
        if (target === 'pickup') {
          setPickup(found);
          setGeocodedPickup(found);
        } else {
          setDropoff(found);
          setGeocodedDropoff(found);
        }
        setMode('map');
        setActiveTarget(target === 'pickup' ? 'dropoff' : 'pickup');
        onToast?.(`Lokasi "${found.label}" ditemukan di peta.`);
      } else {
        onToast?.('Tidak ketemu di peta otomatis — tetap aman pakai ketikan alamatmu.');
      }
    } catch {
      onToast?.('Pencarian peta sedang sibuk — tetap aman pakai ketikan alamatmu.');
    } finally {
      setSearchingTarget('');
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
        setMode('map');
        onToast?.(`Titik ${activeTarget === 'pickup' ? 'A' : 'B'} diatur ke lokasimu.`);
      },
      () => onToast?.('Izin lokasi ditolak. Bisa tetap ketik alamat manual.')
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const finalPickupLabel = (mode === 'map' ? pickup?.label : pickupText).trim();
    const finalDropoffLabel = (mode === 'map' ? dropoff?.label : dropoffText).trim();

    if (!finalPickupLabel || !finalDropoffLabel) {
      setError(
        mode === 'manual'
          ? 'Isi alamat jemput/beli dan tujuan terlebih dahulu.'
          : 'Pilih titik A dan B di peta terlebih dahulu.'
      );
      return;
    }
    if (sameMapPoint) {
      setError('Titik jemput (A) dan tujuan (B) sama. Geser salah satu pin.');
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
        pickup_zone: mode === 'map' ? pickup?.area || 'UNNES' : selectedZone?.area_group || 'UNNES',
        pickup_detail: finalPickupLabel,
        dropoff_zone: mode === 'map' ? dropoff?.area || 'UNNES' : selectedZone?.area_group || 'UNNES',
        dropoff_detail: finalDropoffLabel,
        pickup_lat: effectivePickup?.lat ? Number(effectivePickup.lat) : null,
        pickup_lng: effectivePickup?.lng ? Number(effectivePickup.lng) : null,
        dropoff_lat: effectiveDropoff?.lat ? Number(effectiveDropoff.lat) : null,
        dropoff_lng: effectiveDropoff?.lng ? Number(effectiveDropoff.lng) : null,
        distance_km: distanceKm,
        item_notes: stopsCount > 0 ? `${note.trim()} (+${stopsCount} tempat beli)` : note.trim(),
        service_fee: serviceFee,
        item_budget: budget,
        total_price: totalPrice,
        payment_method: paymentMethod
      });
      setNote('');
      setItemBudget('');
      setExtraStops(0);
      setPickupText('');
      setDropoffText('');
      setGeocodedPickup(null);
      setGeocodedDropoff(null);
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
              Ketik alamat langsung atau pakai peta (opsional)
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
          {/* 1. Service Toggle */}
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

          {/* 2. Mode Switch: Ketik Alamat (Default) vs Peta (Opsional) */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setMode('manual')}
                className={`anim-press inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 ${
                  mode === 'manual' ? 'bg-white text-[#0a3566] shadow-xs' : 'text-slate-500'
                }`}
              >
                <Type className="h-3.5 w-3.5" /> Ketik alamat
              </button>
              <button
                type="button"
                onClick={() => setMode('map')}
                className={`anim-press inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 ${
                  mode === 'map' ? 'bg-white text-[#0a3566] shadow-xs' : 'text-slate-500'
                }`}
              >
                <Map className="h-3.5 w-3.5" /> Pakai peta
              </button>
            </div>
            <button
              type="button"
              onClick={handleSwap}
              className="anim-press inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-[#0a3566] hover:bg-[#e9eff6]"
            >
              <ArrowLeftRight className="h-3 w-3" /> Tukar A/B
            </button>
          </div>

          {/* Manual Input Mode */}
          {mode === 'manual' ? (
            <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-[#f8fafc] p-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-600">Zona acuan ongkir</span>
                <select
                  value={zoneId}
                  onChange={(e) => setZoneId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-[#022638] outline-none focus:border-[#0a3566]"
                >
                  {zoneList.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name} — {fmtRp(isJastip ? z.jastip_fee : z.base_fare)}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-1">
                <span className="text-[11px] font-bold text-[#0a3566]">
                  A · {isJastip ? 'Beli di mana?' : 'Titik jemput'}
                </span>
                <div className="flex gap-1.5">
                  <input
                    required
                    value={pickupText}
                    onChange={(e) => { setPickupText(e.target.value); setGeocodedPickup(null); }}
                    placeholder={isJastip ? 'Contoh: Mie Gacoan Sekaran' : 'Contoh: Kos Gang Mangga no. 12'}
                    className="h-10 w-full flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[#0a3566]"
                  />
                  <button
                    type="button"
                    disabled={searchingTarget === 'pickup'}
                    onClick={() => handleFindOnMap('pickup')}
                    title="Cari titik ini di peta"
                    className="anim-press inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border border-[#0a3566]/20 bg-white px-2.5 text-[11px] font-bold text-[#0a3566]"
                  >
                    <Search className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{searchingTarget === 'pickup' ? 'Cari...' : 'Peta'}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] font-bold text-[#9a7200]">B · Tujuan antar</span>
                <div className="flex gap-1.5">
                  <input
                    required
                    value={dropoffText}
                    onChange={(e) => { setDropoffText(e.target.value); setGeocodedDropoff(null); }}
                    placeholder="Contoh: Gedung D6 FMIPA UNNES"
                    className="h-10 w-full flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[#0a3566]"
                  />
                  <button
                    type="button"
                    disabled={searchingTarget === 'dropoff'}
                    onClick={() => handleFindOnMap('dropoff')}
                    title="Cari titik ini di peta"
                    className="anim-press inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border border-[#0a3566]/20 bg-white px-2.5 text-[11px] font-bold text-[#0a3566]"
                  >
                    <Search className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{searchingTarget === 'dropoff' ? 'Cari...' : 'Peta'}</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1 pt-0.5">
                {UNNES_SPOTS.slice(0, 6).map((spot) => (
                  <button
                    key={spot.id}
                    type="button"
                    onClick={() => {
                      if (!pickupText.trim()) setPickupText(spot.label);
                      else setDropoffText(spot.label);
                    }}
                    className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:border-[#0a3566]"
                  >
                    + {spot.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <UnnesMapPicker
                pickup={pickup}
                dropoff={dropoff}
                activeTarget={activeTarget}
                onPickPoint={handlePickPoint}
                onUseGps={handleUseGps}
                height={215}
              />

              <div className="grid grid-cols-2 gap-2">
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
          )}

          {/* 3. Details */}
          {isJastip ? (
            <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-[#f8fafc] p-3">
              <div className="flex flex-wrap gap-1.5">
                {POPULAR_JASTIP_SPOTS.map((spot) => (
                  <button
                    key={spot}
                    type="button"
                    onClick={() => {
                      setPickupText(spot);
                      setPickup((prev) => ({ ...prev, label: spot }));
                    }}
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

          {/* 4. Payment */}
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

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span>
              Jasa acuan <strong className="num text-[#022638]">{fmtRp(serviceFee)}</strong>
              {budget > 0 && <> + barang <strong className="num text-[#022638]">{fmtRp(budget)}</strong></>}
            </span>
            <span className="text-[11px] text-slate-400">Opsional — bisa nego driver</span>
          </div>

          {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}

          <button
            type="submit"
            disabled={busy || sameMapPoint}
            className="anim-press flex h-13 w-full items-center justify-between rounded-2xl bg-[#0a3566] px-5 text-sm font-extrabold text-white shadow-lg shadow-[#0a3566]/20 hover:bg-[#022638] disabled:opacity-50"
          >
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#f7ca14]">
              <MapPin className="h-3.5 w-3.5" />
              {distanceKm > 0 ? `${distanceKm} km` : selectedZone?.area_group || 'Manual'}
            </span>
            <span>{busy ? 'Mengirim...' : 'Pesan sekarang'}</span>
            <span className="num text-base font-extrabold">{fmtRp(totalPrice)}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
