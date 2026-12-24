import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Bike,
  Check,
  ChevronDown,
  LocateFixed,
  Map,
  MapPin,
  Plus,
  QrCode,
  ShoppingBag,
  Trash2,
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
  getZoneFee,
  JASTIP_BASE_FEE,
  JASTIP_EXTRA_STOP_FEE,
  parseGmapsCoords,
  POPULAR_JASTIP_SPOTS,
  searchUnnesPlaces,
  UNNES_SPOTS
} from '../data/unnes';
import { requestCurrentPosition } from '../lib/geo';
import { GeoHelpNotice } from './GeoHelpNotice';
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
  const [zoneMenuOpen, setZoneMenuOpen] = useState(false);
  const zoneMenuRef = useRef(null);

  // Dynamic places for Jastip (A1, A2, ...) or single pickup for Anjem
  const [pickupPlaces, setPickupPlaces] = useState(['']);
  const [dropoffText, setDropoffText] = useState('');

  // Live autocomplete suggestions
  const [suggestTarget, setSuggestTarget] = useState(null); // 'pickup_0' | 'dropoff' | etc
  const [suggestions, setSuggestions] = useState([]);
  const [searchingSuggest, setSearchingSuggest] = useState(false);
  const debounceRef = useRef(null);

  // Coordinates (optional / auto-resolved from suggestion, GPS, or Google Maps URL)
  const [activeTarget, setActiveTarget] = useState('pickup');
  const [pickup, setPickup] = useState(UNNES_SPOTS[1]); // FMIPA
  const [dropoff, setDropoff] = useState(UNNES_SPOTS[7]); // Sekaran
  const [geocodedPickup, setGeocodedPickup] = useState(null);
  const [geocodedDropoff, setGeocodedDropoff] = useState(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [geoInfo, setGeoInfo] = useState(null);
  const [lastGpsTarget, setLastGpsTarget] = useState('dropoff');

  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('qris');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setZoneMenuOpen(false);
    setSuggestions([]);
    setSuggestTarget(null);
    if (initialOrder) {
      const nextType = initialOrder.service_type || initialType;
      setServiceType(nextType);
      const splitPlaces =
        nextType === 'jastip' && String(initialOrder.pickup_detail || '').includes(' · ')
          ? String(initialOrder.pickup_detail).split(' · ').map((s) => s.trim()).filter(Boolean)
          : [initialOrder.pickup_detail || ''];
      setPickupPlaces(splitPlaces.length ? splitPlaces : ['']);
      setDropoffText(initialOrder.dropoff_detail || '');
      const pLat = Number(initialOrder.pickup_lat);
      const pLng = Number(initialOrder.pickup_lng);
      const dLat = Number(initialOrder.dropoff_lat);
      const dLng = Number(initialOrder.dropoff_lng);
      if (Number.isFinite(pLat) && pLat !== 0 && Number.isFinite(dLat) && dLat !== 0) {
        const pObj = { lat: pLat, lng: pLng, label: splitPlaces[0] || 'Titik A', area: initialOrder.pickup_zone || 'UNNES' };
        const dObj = { lat: dLat, lng: dLng, label: initialOrder.dropoff_detail || 'Titik B', area: initialOrder.dropoff_zone || 'UNNES' };
        setPickup(pObj);
        setDropoff(dObj);
        setGeocodedPickup(pObj);
        setGeocodedDropoff(dObj);
      } else {
        setGeocodedPickup(null);
        setGeocodedDropoff(null);
      }
      const cleanNote = String(initialOrder.item_notes || '').replace(/\s*\(\+\d+\s*tempat beli\)\s*/i, '').trim();
      setNote(cleanNote);
      setPaymentMethod(initialOrder.payment_method || 'qris');
      setMode('manual');
      return;
    }
    setServiceType(initialType);
    setMode('manual');
    setPickupPlaces(['']);
    setDropoffText('');
    setGeocodedPickup(null);
    setGeocodedDropoff(null);
    setActiveTarget('pickup');
  }, [open, initialType, initialOrder]);

  // Close custom zone dropdown when clicking outside
  useEffect(() => {
    if (!zoneMenuOpen) return undefined;
    const onOutside = (e) => {
      if (zoneMenuRef.current && !zoneMenuRef.current.contains(e.target)) {
        setZoneMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [zoneMenuOpen]);

  useEffect(() => () => clearTimeout(debounceRef.current), []);

  if (!open) return null;

  const isJastip = serviceType === 'jastip';
  const extraStops = isJastip ? Math.max(0, pickupPlaces.length - 1) : 0;

  const effectivePickup = mode === 'map' ? pickup : geocodedPickup;
  const effectiveDropoff = mode === 'map' ? dropoff : geocodedDropoff;
  const distanceKm =
    effectivePickup?.lat && effectiveDropoff?.lat
      ? calcDistanceKm(effectivePickup, effectiveDropoff)
      : 0;
  const sameMapPoint = mode === 'map' && distanceKm === 0;

  const serviceFee =
    mode === 'map' && distanceKm > 0
      ? estimateFeeFromDistance(serviceType, distanceKm, extraStops)
      : getZoneFee(zoneList, zoneId, serviceType, extraStops);

  const selectedZone = zoneList.find((z) => z.id === zoneId) || zoneList[0];

  const triggerAutoSuggest = (targetKey, value) => {
    clearTimeout(debounceRef.current);
    const parsed = parseGmapsCoords(value);
    if (parsed) {
      if (targetKey === 'dropoff') {
        setGeocodedDropoff(parsed);
        setDropoff(parsed);
      } else {
        setGeocodedPickup(parsed);
        setPickup(parsed);
      }
      setSuggestTarget(null);
      setSuggestions([]);
      onToast?.('Koordinat dari link Google Maps otomatis terdeteksi.');
      return;
    }

    if (String(value || '').trim().length < 2) {
      setSuggestions([]);
      setSearchingSuggest(false);
      return;
    }

    setSuggestTarget(targetKey);
    setSearchingSuggest(true);
    debounceRef.current = setTimeout(async () => {
      const results = await searchUnnesPlaces(value);
      setSuggestions(results);
      setSearchingSuggest(false);
    }, 320);
  };

  const applySuggestion = (targetKey, item) => {
    if (targetKey === 'dropoff') {
      setDropoffText(item.label);
      setDropoff(item);
      setGeocodedDropoff(item);
    } else {
      const idx = Number(String(targetKey).split('_')[1] || 0);
      setPickupPlaces((prev) => prev.map((p, i) => (i === idx ? item.label : p)));
      if (idx === 0) {
        setPickup(item);
        setGeocodedPickup(item);
      }
    }
    setSuggestions([]);
    setSuggestTarget(null);
  };

  const handlePickPoint = (target, point) => {
    setError('');
    if (target === 'pickup') {
      setPickup(point);
      setGeocodedPickup(point);
      setPickupPlaces((prev) => prev.map((p, i) => (i === 0 ? point.label : p)));
      setActiveTarget('dropoff');
    } else {
      setDropoff(point);
      setGeocodedDropoff(point);
      setDropoffText(point.label || '');
    }
  };

  const handleSwap = () => {
    if (mode === 'map') {
      const oldP = pickup;
      setPickup(dropoff);
      setDropoff(oldP);
    } else {
      const first = pickupPlaces[0] || '';
      setPickupPlaces((prev) => prev.map((p, i) => (i === 0 ? dropoffText : p)));
      setDropoffText(first);
      const oldG = geocodedPickup;
      setGeocodedPickup(geocodedDropoff);
      setGeocodedDropoff(oldG);
    }
  };

  const handleUseCurrentFor = async (target) => {
    setLastGpsTarget(target);
    setGeoInfo(null);
    setGpsBusy(true);
    try {
      const pos = await requestCurrentPosition();
      const point = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        label: 'Lokasi terkini (GPS)',
        area: 'GPS'
      };
      if (target === 'dropoff') {
        setDropoffText(point.label);
        setDropoff(point);
        setGeocodedDropoff(point);
        onToast?.('Tujuan antar diisi ke lokasi terkinimu.', 'success');
      } else {
        setPickupPlaces((prev) => prev.map((p, i) => (i === 0 ? point.label : p)));
        setPickup(point);
        setGeocodedPickup(point);
        onToast?.('Titik jemput diisi ke lokasi terkinimu.', 'success');
      }
    } catch (err) {
      setGeoInfo(err?.geoInfo || {
        code: 'denied',
        title: 'Izin lokasi diblokir',
        message: 'Ketuk ikon setelan/gembok di browser → Lokasi → Izinkan, lalu coba lagi.'
      });
    } finally {
      setGpsBusy(false);
    }
  };

  const addPickupPlace = () => {
    if (pickupPlaces.length >= 6) return;
    setPickupPlaces((prev) => [...prev, '']);
  };

  const removePickupPlace = (idx) => {
    if (pickupPlaces.length <= 1) return;
    setPickupPlaces((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanedPlaces = pickupPlaces.map((p) => p.trim()).filter(Boolean);
    const finalPickupLabel = mode === 'map'
      ? (isJastip && cleanedPlaces.length > 1 ? cleanedPlaces.join(' · ') : (pickup?.label || '').trim())
      : cleanedPlaces.join(' · ');
    const finalDropoffLabel = (mode === 'map' ? dropoff?.label : dropoffText).trim();

    if (!finalPickupLabel || !finalDropoffLabel) {
      setError(
        isJastip
          ? 'Isi minimal 1 tempat beli (A1) dan tujuan antar (B).'
          : 'Isi titik jemput (A) dan tujuan antar (B).'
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
        item_notes:
          extraStops > 0
            ? `${note.trim()} (+${extraStops} tempat beli)`
            : note.trim(),
        service_fee: serviceFee,
        item_budget: 0, // Diisi oleh jastiper setelah menerima/berbelanja
        total_price: serviceFee,
        payment_method: paymentMethod
      });
      setNote('');
      setPickupPlaces(['']);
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
              Ketik tempat (muncul saran otomatis) atau pakai peta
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
          {/* 1. Compact Inline Service Toggle */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#f1f4f8] p-1">
            <button
              type="button"
              onClick={() => {
                setServiceType('anjem');
                setPickupPlaces((prev) => [prev[0] || '']);
                setError('');
              }}
              className={`anim-press inline-flex h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-extrabold ${
                !isJastip ? 'bg-[#0a3566] text-white shadow-xs' : 'text-slate-600'
              }`}
            >
              <Bike className={`h-4 w-4 shrink-0 ${!isJastip ? 'text-[#f7ca14]' : ''}`} />
              <span>Anjem</span>
              <span className={`num rounded px-1.5 py-0.5 text-[10px] font-bold ${!isJastip ? 'bg-white/15 text-[#f7ca14]' : 'bg-slate-200/80 text-slate-600'}`}>
                7rb
              </span>
            </button>
            <button
              type="button"
              onClick={() => { setServiceType('jastip'); setError(''); }}
              className={`anim-press inline-flex h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-extrabold ${
                isJastip ? 'bg-[#f7ca14] text-[#022638] shadow-xs' : 'text-slate-600'
              }`}
            >
              <ShoppingBag className="h-4 w-4 shrink-0" />
              <span>Jastip</span>
              <span className={`num rounded px-1.5 py-0.5 text-[10px] font-bold ${isJastip ? 'bg-[#022638]/12 text-[#022638]' : 'bg-slate-200/80 text-slate-600'}`}>
                6rb
              </span>
            </button>
          </div>

          {/* 2. Mode Switch */}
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

          {mode === 'manual' ? (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-[#f8fafc] p-3.5">
              {/* Polished Custom Zone Dropdown */}
              <div ref={zoneMenuRef} className="relative space-y-1">
                <span className="text-[11px] font-bold text-slate-600">Zona acuan ongkir</span>
                <button
                  type="button"
                  onClick={() => setZoneMenuOpen((v) => !v)}
                  className="anim-press flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3.5 text-left text-xs font-bold text-[#022638] hover:border-[#0a3566]"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 rounded-md bg-[#e9eff6] px-1.5 py-0.5 text-[10px] font-extrabold text-[#0a3566]">
                      {selectedZone?.area_group}
                    </span>
                    <span className="truncate">{selectedZone?.name}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <span className="num font-extrabold text-[#0a3566]">
                      {fmtRp(isJastip ? selectedZone?.jastip_fee : selectedZone?.base_fare)}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-slate-500 transition-transform ${zoneMenuOpen ? 'rotate-180' : ''}`}
                    />
                  </span>
                </button>

                {zoneMenuOpen && (
                  <div className="anim-dialog absolute inset-x-0 top-full z-40 mt-1.5 max-h-60 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-[#022638]/15">
                    {zoneList.map((z) => {
                      const active = z.id === zoneId;
                      return (
                        <button
                          key={z.id}
                          type="button"
                          onClick={() => {
                            setZoneId(z.id);
                            setZoneMenuOpen(false);
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs ${
                            active ? 'bg-[#0a3566] text-white' : 'text-[#022638] hover:bg-[#f1f5f9]'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            {active ? (
                              <Check className="h-3.5 w-3.5 shrink-0 text-[#f7ca14]" />
                            ) : (
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                            )}
                            <span className="truncate font-bold">{z.name}</span>
                          </span>
                          <span className={`num shrink-0 font-extrabold ${active ? 'text-[#f7ca14]' : 'text-[#0a3566]'}`}>
                            {fmtRp(isJastip ? z.jastip_fee : z.base_fare)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Dynamic Pickup Place(s) A1, A2, ... */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#0a3566]">
                    {isJastip ? 'A · Beli di mana?' : 'A · Titik jemput'}
                  </span>
                  {isJastip && (
                    <button
                      type="button"
                      onClick={addPickupPlace}
                      className="anim-press inline-flex items-center gap-1 rounded-full bg-[#fff6cf] px-2.5 py-0.5 text-[10px] font-extrabold text-[#755800]"
                    >
                      <Plus className="h-3 w-3" /> Tambah tempat (+2rb)
                    </button>
                  )}
                </div>

                {pickupPlaces.map((val, idx) => {
                  const key = `pickup_${idx}`;
                  const showDrop = suggestTarget === key && (searchingSuggest || suggestions.length > 0);
                  return (
                    <div key={key} className="relative space-y-1">
                      <div className="flex items-center gap-1.5">
                        {isJastip && (
                          <span className="flex h-10 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0a3566] text-[10px] font-extrabold text-[#f7ca14]">
                            A{idx + 1}
                          </span>
                        )}
                        <input
                          required={idx === 0}
                          value={val}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            setPickupPlaces((prev) => prev.map((p, i) => (i === idx ? nextVal : p)));
                            if (idx === 0) setGeocodedPickup(null);
                            triggerAutoSuggest(key, nextVal);
                          }}
                          onFocus={() => {
                            if (val.trim().length >= 2) triggerAutoSuggest(key, val);
                          }}
                          placeholder={
                            isJastip
                              ? idx === 0
                                ? 'Tempat beli 1 (cth: Gacoan Sekaran)'
                                : `Tempat beli ${idx + 1} (cth: Mixue Sekaran)`
                              : 'Ketik tempat / paste link Google Maps'
                          }
                          className="h-10 w-full flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[#0a3566]"
                        />
                        {idx > 0 ? (
                          <button
                            type="button"
                            onClick={() => removePickupPlace(idx)}
                            aria-label="Hapus tempat beli"
                            className="flex h-10 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={gpsBusy}
                            onClick={() => handleUseCurrentFor('pickup')}
                            title="Gunakan lokasi terkini"
                            className="anim-press flex h-10 w-9 shrink-0 items-center justify-center rounded-xl border border-[#0a3566]/20 bg-white text-[#0a3566]"
                          >
                            <LocateFixed className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      {showDrop && (
                        <div className="anim-fade absolute inset-x-0 top-full z-40 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                          {searchingSuggest && suggestions.length === 0 ? (
                            <p className="px-3 py-2 text-[11px] text-slate-500">Mencari di sekitar UNNES...</p>
                          ) : (
                            suggestions.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => applySuggestion(key, item)}
                                className="flex w-full items-start gap-2 border-b border-slate-100 px-3 py-2 text-left text-xs last:border-b-0 hover:bg-[#e9eff6]"
                              >
                                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0a3566]" />
                                <span className="min-w-0">
                                  <span className="block truncate font-bold text-[#022638]">{item.label}</span>
                                  <span className="block truncate text-[10px] text-slate-500">{item.subtitle || item.area}</span>
                                </span>
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {isJastip && (
                  <div className="flex flex-wrap gap-1">
                    {POPULAR_JASTIP_SPOTS.slice(0, 5).map((spot) => (
                      <button
                        key={spot}
                        type="button"
                        onClick={() => {
                          setPickupPlaces((prev) => {
                            const emptyIdx = prev.findIndex((p) => !p.trim());
                            if (emptyIdx >= 0) return prev.map((p, i) => (i === emptyIdx ? spot : p));
                            return [...prev, spot].slice(0, 6);
                          });
                        }}
                        className="rounded-full bg-[#fff6cf] px-2 py-0.5 text-[10px] font-bold text-[#755800]"
                      >
                        + {spot}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Dropoff B with Recommended Current Location + Google Maps link */}
              <div className="relative space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#9a7200]">B · Tujuan antar</span>
                  <button
                    type="button"
                    disabled={gpsBusy}
                    onClick={() => handleUseCurrentFor('dropoff')}
                    className="anim-press inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700"
                  >
                    <LocateFixed className="h-3 w-3" /> {gpsBusy ? 'Mencari...' : 'Lokasi terkini (rekomen)'}
                  </button>
                </div>
                <input
                  required
                  value={dropoffText}
                  onChange={(e) => {
                    setDropoffText(e.target.value);
                    setGeocodedDropoff(null);
                    triggerAutoSuggest('dropoff', e.target.value);
                  }}
                  onFocus={() => {
                    if (dropoffText.trim().length >= 2) triggerAutoSuggest('dropoff', dropoffText);
                  }}
                  placeholder="Ketik alamat, pilih GPS, atau paste link Google Maps"
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[#0a3566]"
                />
                {suggestTarget === 'dropoff' && (searchingSuggest || suggestions.length > 0) && (
                  <div className="anim-fade absolute inset-x-0 top-full z-40 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                    {searchingSuggest && suggestions.length === 0 ? (
                      <p className="px-3 py-2 text-[11px] text-slate-500">Mencari di sekitar UNNES...</p>
                    ) : (
                      suggestions.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => applySuggestion('dropoff', item)}
                          className="flex w-full items-start gap-2 border-b border-slate-100 px-3 py-2 text-left text-xs last:border-b-0 hover:bg-[#fff9db]"
                        >
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#b78900]" />
                          <span className="min-w-0">
                            <span className="block truncate font-bold text-[#022638]">{item.label}</span>
                            <span className="block truncate text-[10px] text-slate-500">{item.subtitle || item.area}</span>
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Mini auto-preview badge when coordinates are matched */}
              {(geocodedPickup || geocodedDropoff) && (
                <p className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-800">
                  <MapPin className="h-3 w-3" />
                  Titik peta terdeteksi{distanceKm > 0 ? ` · ${distanceKm} km` : ''}
                  <button type="button" onClick={() => setMode('map')} className="ml-1 underline">
                    Lihat peta
                  </button>
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <UnnesMapPicker
                pickup={pickup}
                dropoff={dropoff}
                activeTarget={activeTarget}
                onPickPoint={handlePickPoint}
                onUseGps={() => handleUseCurrentFor(activeTarget)}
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

          {/* 3. Details (Jastip total filled by Jastiper, NOT customer!) */}
          {isJastip ? (
            <div className="space-y-2 rounded-2xl border border-amber-200 bg-[#fffdf4] p-3">
              <textarea
                rows={2}
                required
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Daftar titipan (cth: Gacoan Lv 2 + Es Teklek, Mixue Sundae Oreo)"
                className="w-full rounded-xl border border-amber-200 bg-white p-3 text-sm outline-none focus:border-[#0a3566]"
              />
              <p className="text-[11px] leading-relaxed text-[#755800]">
                <strong>Catatan:</strong> total harga barang belanjaan &amp; ongkir akhir akan <strong>diisi oleh jastiper</strong> setelah pesanan diterima / dibelanjakan. QRIS dinamis otomatis menyesuaikan nominal akhir.
              </p>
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
              Acuan jasa <strong className="num text-[#022638]">{fmtRp(serviceFee)}</strong>
              {extraStops > 0 && <span className="text-[#755800]"> (+{extraStops} tempat)</span>}
            </span>
            <span className="text-[11px] text-slate-500">
              {isJastip ? 'Total belanja diisi jastiper' : 'Opsional — bisa nego driver'}
            </span>
          </div>

          {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}
          {geoInfo && (
            <GeoHelpNotice
              info={geoInfo}
              onRetry={() => handleUseCurrentFor(lastGpsTarget)}
              onDismiss={() => setGeoInfo(null)}
            />
          )}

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
            <span className="num text-base font-extrabold">{fmtRp(serviceFee)}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
