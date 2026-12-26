import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Bike,
  Bookmark,
  CalendarClock,
  Check,
  ChevronDown,
  LocateFixed,
  Map,
  MapPin,
  Plus,
  QrCode,
  ShoppingBag,
  Trash2,
  Wallet,
  X
} from 'lucide-react';
import {
  calcDistanceKm,
  DEFAULT_ZONES,
  estimateFeeFromDistance,
  fmtRp,
  getZoneFee,
  parseGmapsCoords,
  POPULAR_JASTIP_SPOTS,
  QUICK_ROUTE_TEMPLATES,
  searchUnnesPlaces,
  UNNES_SPOTS
} from '../data/unnes';
import { requestCurrentPosition } from '../lib/geo';
import { savePlace } from '../lib/nesstipApi';
import { GeoHelpNotice } from './GeoHelpNotice';
import { UnnesMapPicker } from './UnnesMapPicker';

const QUICK_SPOTS = ['Rektorat UNNES', 'FMIPA (D6)', 'Sekaran / Gg. Mangga', 'Banaran'];

export function CreateOrderModal({
  open,
  initialType = 'anjem',
  initialOrder = null,
  zones = DEFAULT_ZONES,
  profile = null,
  savedPlaces = [],
  onSavedPlacesChange,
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

  const [pickupPlaces, setPickupPlaces] = useState(['']);
  const [dropoffText, setDropoffText] = useState('');

  const [suggestTarget, setSuggestTarget] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [searchingSuggest, setSearchingSuggest] = useState(false);
  const debounceRef = useRef(null);

  const [activeTarget, setActiveTarget] = useState('pickup');
  const [pickup, setPickup] = useState(UNNES_SPOTS[1]);
  const [dropoff, setDropoff] = useState(UNNES_SPOTS[7]);
  const [geocodedPickup, setGeocodedPickup] = useState(null);
  const [geocodedDropoff, setGeocodedDropoff] = useState(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [geoInfo, setGeoInfo] = useState(null);
  const [lastGpsTarget, setLastGpsTarget] = useState('dropoff');

  const [note, setNote] = useState('');
  const [scheduledEnabled, setScheduledEnabled] = useState(false);
  const [scheduledAt, setScheduledAt] = useState('');
  const [saveChipTarget, setSaveChipTarget] = useState('pickup');
  const [showQuickSave, setShowQuickSave] = useState(false);
  const [quickSaveLabel, setQuickSaveLabel] = useState('');
  const [quickSaveBusy, setQuickSaveBusy] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('qris');
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirmOpen(false);
    setGeoInfo(null);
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
    setScheduledEnabled(false);
    setScheduledAt('');
    setGeocodedPickup(null);
    setGeocodedDropoff(null);
    setActiveTarget('pickup');
  }, [open, initialType, initialOrder]);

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

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape' || busy) return;
      if (confirmOpen) setConfirmOpen(false);
      else onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, confirmOpen, onClose]);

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
      onToast?.('Koordinat link Google Maps terdeteksi!', 'success');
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
    }, 300);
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

  const handleUseCurrentFor = async (target, { silentNotice = false } = {}) => {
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
        if (!silentNotice) onToast?.('Tujuan diisi ke lokasi terkinimu.', 'success');
      } else {
        setPickupPlaces((prev) => prev.map((p, i) => (i === 0 ? point.label : p)));
        setPickup(point);
        setGeocodedPickup(point);
        if (!silentNotice) onToast?.('Titik jemput diisi ke lokasi terkinimu.', 'success');
      }
      return { ok: true, point };
    } catch (err) {
      setGeoInfo(err?.geoInfo || {
        code: 'denied',
        title: 'Izin lokasi diblokir',
        message: 'Ketuk ikon gembok / setelan di browser → Lokasi → Izinkan, lalu coba lagi.'
      });
      return { ok: false, point: null };
    } finally {
      setGpsBusy(false);
    }
  };

  const validateBeforeConfirm = (e) => {
    e.preventDefault();
    const cleanedPlaces = pickupPlaces.map((p) => p.trim()).filter(Boolean);
    const finalPickupLabel = mode === 'map'
      ? (isJastip && cleanedPlaces.length > 1 ? cleanedPlaces.join(' · ') : (pickup?.label || '').trim())
      : cleanedPlaces.join(' · ');
    const finalDropoffLabel = (mode === 'map' ? dropoff?.label : dropoffText).trim();

    if (!finalPickupLabel || !finalDropoffLabel) {
      setError(
        isJastip
          ? 'Isi tempat beli (A) dan tujuan antar (B).'
          : 'Isi titik jemput (A) dan tujuan (B).'
      );
      return;
    }
    if (sameMapPoint) {
      setError('Titik jemput dan tujuan sama. Geser salah satu pin.');
      return;
    }
    if (isJastip && !note.trim()) {
      setError('Tulis barang atau makanan yang dititipkan.');
      return;
    }
    setError('');
    setConfirmOpen(true);
  };

  const handleConfirmSubmit = async () => {
    const cleanedPlaces = pickupPlaces.map((p) => p.trim()).filter(Boolean);
    const finalPickupLabel = mode === 'map'
      ? (isJastip && cleanedPlaces.length > 1 ? cleanedPlaces.join(' · ') : (pickup?.label || '').trim())
      : cleanedPlaces.join(' · ');
    const finalDropoffLabel = (mode === 'map' ? dropoff?.label : dropoffText).trim();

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
        item_notes: extraStops > 0 ? `${note.trim()} (+${extraStops} tempat beli)` : note.trim(),
        service_fee: serviceFee,
        item_budget: 0,
        total_price: serviceFee,
        payment_method: paymentMethod,
        scheduled_at: scheduledEnabled && scheduledAt ? new Date(scheduledAt).toISOString() : null
      });
      setNote('');
      setPickupPlaces(['']);
      setDropoffText('');
      setScheduledEnabled(false);
      setScheduledAt('');
      setGeocodedPickup(null);
      setGeocodedDropoff(null);
      setConfirmOpen(false);
      onClose();
    } catch (err) {
      setConfirmOpen(false);
      setError(err?.message || 'Gagal membuat pesanan. Coba ulangi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
      className="anim-fade fixed inset-0 z-50 flex items-end justify-center bg-[#022638]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div className="anim-dialog flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        {/* Sticky Minimal Header */}
        <div className="shrink-0 border-b border-slate-100 px-5 pb-3 pt-2.5 sm:pt-4">
          <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-slate-200 sm:hidden" aria-hidden="true" />
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-base font-extrabold leading-tight text-[#022638]">
                {initialOrder ? 'Pesan lagi' : isJastip ? 'Pesan Jastip' : 'Pesan Anjem'}
              </h2>
              <p className="text-[11px] text-slate-500">
                {isJastip ? 'Titip beli dari 1 atau beberapa tempat' : 'Antar jemput sekitar kampus & Semarang'}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMode(mode === 'map' ? 'manual' : 'map')}
                className={`anim-press inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-[11px] font-bold ${
                  mode === 'map'
                    ? 'border-[#0a3566] bg-[#0a3566] text-[#f7ca14]'
                    : 'border-slate-200 bg-slate-50 text-[#0a3566] hover:bg-[#e9eff6]'
                }`}
              >
                <Map className="h-3.5 w-3.5" />
                {mode === 'map' ? 'Ketik' : 'Peta'}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup"
                className="anim-press flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-[#022638]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <form onSubmit={validateBeforeConfirm} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-5 py-3.5">
          {/* 1. Service Toggle */}
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#f1f4f8] p-1">
            <button
              type="button"
              onClick={() => {
                setServiceType('anjem');
                setPickupPlaces((prev) => [prev[0] || '']);
                setError('');
              }}
              className={`anim-press inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-extrabold ${
                !isJastip ? 'bg-[#0a3566] text-white shadow-xs' : 'text-slate-600 hover:text-[#022638]'
              }`}
            >
              <Bike className={`h-4 w-4 shrink-0 ${!isJastip ? 'text-[#f7ca14]' : ''}`} />
              <span>Anjem</span>
              <span className={`num rounded px-1.5 py-0.5 text-[10px] font-bold ${!isJastip ? 'bg-white/15 text-[#f7ca14]' : 'bg-slate-200/80 text-slate-600'}`}>7rb</span>
            </button>
            <button
              type="button"
              onClick={() => { setServiceType('jastip'); setError(''); }}
              className={`anim-press inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-extrabold ${
                isJastip ? 'bg-[#f7ca14] text-[#022638] shadow-xs' : 'text-slate-600 hover:text-[#022638]'
              }`}
            >
              <ShoppingBag className="h-4 w-4 shrink-0" />
              <span>Jastip</span>
              <span className={`num rounded px-1.5 py-0.5 text-[10px] font-bold ${isJastip ? 'bg-[#022638]/12 text-[#022638]' : 'bg-slate-200/80 text-slate-600'}`}>6rb</span>
            </button>
          </div>

          {/* 1-tap Popular Route Templates (including Stasiun Tawang/Poncol) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
            {QUICK_ROUTE_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={async () => {
                  setServiceType(tpl.service_type);
                  setDropoffText(tpl.dropoff);
                  const matchZone = zoneList.find((z) => z.id === tpl.zone_id);
                  if (matchZone) setZoneId(matchZone.id);
                  const dSpot = UNNES_SPOTS.find((s) => s.label === tpl.dropoff);
                  if (dSpot) {
                    setDropoff(dSpot);
                    setGeocodedDropoff(dSpot);
                  }
                  setError('');

                  if (tpl.useCurrentPickup) {
                    const alreadyGps =
                      geocodedPickup?.area === 'GPS' || pickup?.area === 'GPS';
                    const hasCustomPickup = Boolean((pickupPlaces[0] || '').trim());
                    if (!alreadyGps && !hasCustomPickup) {
                      onToast?.('Mendeteksi lokasi jemput terkini (GPS)...', 'info');
                      const res = await handleUseCurrentFor('pickup', { silentNotice: true });
                      if (res.ok) {
                        onToast?.(`Tujuan ${tpl.dropoff} · Jemput di lokasi terkinimu.`, 'success');
                      } else {
                        onToast?.('Gagal akses GPS — isi titik jemput manual atau izinkan lokasi.', 'warning');
                      }
                    } else if (!alreadyGps && hasCustomPickup) {
                      onToast?.(`Tujuan diisi: ${tpl.dropoff}. Titik jemputmu tetap dipertahankan.`, 'success');
                    } else {
                      onToast?.(`Tujuan diisi: ${tpl.dropoff}.`, 'success');
                    }
                    return;
                  }

                  setPickupPlaces([tpl.pickup]);
                  const pSpot = UNNES_SPOTS.find((s) => s.label === tpl.pickup);
                  if (pSpot) {
                    setPickup(pSpot);
                    setGeocodedPickup(pSpot);
                  }
                }}
                className="anim-press inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#0a3566]/15 bg-[#f4f7fb] px-3 py-1 text-[11px] font-bold text-[#0a3566] hover:border-[#0a3566]"
              >
                <span>{tpl.label}</span>
                <span className="num rounded bg-[#f7ca14] px-1 py-0.5 text-[9px] font-extrabold text-[#022638]">
                  ~{tpl.tag}
                </span>
              </button>
            ))}
          </div>

          {/* Compact Saved Places Strip */}
          {(savedPlaces.length > 0 || profile?.id) && (
            <div className="space-y-1.5 rounded-2xl border border-slate-200/75 bg-[#f8fafc] px-2.5 py-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-bold text-slate-600">
                  <Bookmark className="h-3.5 w-3.5 shrink-0 text-[#0a3566]" />
                  <span className="truncate font-extrabold text-[#022638]">Tersimpan</span>
                  <div className="inline-flex shrink-0 rounded-lg bg-white p-0.5 text-[10px] font-extrabold shadow-xs">
                    <button
                      type="button"
                      onClick={() => setSaveChipTarget('pickup')}
                      className={`rounded-md px-1.5 py-0.5 transition-colors ${saveChipTarget === 'pickup' ? 'bg-[#0a3566] text-[#f7ca14]' : 'text-slate-500'}`}
                    >
                      A
                    </button>
                    <button
                      type="button"
                      onClick={() => setSaveChipTarget('dropoff')}
                      className={`rounded-md px-1.5 py-0.5 transition-colors ${saveChipTarget === 'dropoff' ? 'bg-[#f7ca14] text-[#022638]' : 'text-slate-500'}`}
                    >
                      B
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowQuickSave((v) => !v)}
                  className="shrink-0 text-[10px] font-extrabold text-[#0a3566] hover:underline"
                >
                  {showQuickSave ? 'Tutup' : `+ Simpan ${saveChipTarget === 'pickup' ? 'A' : 'B'}`}
                </button>
              </div>

              {savedPlaces.length > 0 && (
                <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
                  {savedPlaces.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => {
                        const pt = {
                          label: sp.address,
                          area: sp.area || sp.label,
                          lat: Number(sp.lat) || undefined,
                          lng: Number(sp.lng) || undefined
                        };
                        if (saveChipTarget === 'pickup') {
                          setPickupPlaces((prev) => prev.map((p, i) => (i === 0 ? sp.address : p)));
                          if (pt.lat && pt.lng) {
                            setPickup(pt);
                            setGeocodedPickup(pt);
                          }
                          setSaveChipTarget('dropoff');
                          onToast?.(`Titik A diisi: ${sp.label}`, 'success');
                        } else {
                          setDropoffText(sp.address);
                          if (pt.lat && pt.lng) {
                            setDropoff(pt);
                            setGeocodedDropoff(pt);
                          }
                          onToast?.(`Titik B diisi: ${sp.label}`, 'success');
                        }
                        setError('');
                      }}
                      className="anim-press inline-flex shrink-0 items-center gap-1 rounded-full border border-[#0a3566]/15 bg-white px-2.5 py-1 text-[11px] font-bold text-[#022638] hover:border-[#0a3566] hover:bg-[#e9eff6]"
                    >
                      <span className="max-w-[120px] truncate">{sp.label}</span>
                    </button>
                  ))}
                </div>
              )}

              {showQuickSave && (
                <div className="flex items-center gap-1.5 pt-0.5">
                  <input
                    value={quickSaveLabel}
                    onChange={(e) => setQuickSaveLabel(e.target.value)}
                    maxLength={40}
                    placeholder="Nama singkat (cth: Kos, FMIPA)"
                    className="h-8 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] outline-none focus:border-[#0a3566]"
                  />
                  <button
                    type="button"
                    disabled={quickSaveBusy}
                    onClick={async () => {
                      const isA = saveChipTarget === 'pickup';
                      const addr = (isA ? (mode === 'map' ? pickup?.label : pickupPlaces[0]) : (mode === 'map' ? dropoff?.label : dropoffText)) || '';
                      const pt = isA ? (geocodedPickup || pickup) : (geocodedDropoff || dropoff);
                      if (!quickSaveLabel.trim() || !addr.trim()) {
                        onToast?.('Isi nama singkat & alamat dulu.', 'warning');
                        return;
                      }
                      setQuickSaveBusy(true);
                      try {
                        const saved = await savePlace(profile?.id, {
                          label: quickSaveLabel,
                          address: addr,
                          area: pt?.area || '',
                          lat: mode === 'map' || geocodedPickup || geocodedDropoff ? pt?.lat : null,
                          lng: mode === 'map' || geocodedPickup || geocodedDropoff ? pt?.lng : null,
                          kind: /kos|rumah|home/i.test(quickSaveLabel) ? 'home' : /kampus|fmipa|fbs|ft|feb|fis|fik|rektorat/i.test(quickSaveLabel) ? 'campus' : 'other'
                        });
                        onSavedPlacesChange?.((prev) => [saved, ...prev.filter((p) => p.id !== saved.id && p.label.toLowerCase() !== saved.label.toLowerCase())]);
                        setQuickSaveLabel('');
                        setShowQuickSave(false);
                        onToast?.(`Alamat "${saved.label}" disimpan!`, 'success');
                      } catch (err) {
                        onToast?.(err?.message || 'Gagal menyimpan alamat.', 'error');
                      } finally {
                        setQuickSaveBusy(false);
                      }
                    }}
                    className="anim-press inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[#0a3566] px-2.5 text-[11px] font-extrabold text-[#f7ca14] disabled:opacity-60"
                  >
                    <Check className="h-3 w-3" /> Simpan
                  </button>
                </div>
              )}
            </div>
          )}

          {mode === 'manual' ? (
            <div className="space-y-2.5">
              {/* Pickup A */}
              {pickupPlaces.map((val, idx) => {
                const key = `pickup_${idx}`;
                const showDrop = suggestTarget === key && (searchingSuggest || suggestions.length > 0);
                return (
                  <div key={key} className="relative">
                    <div className="flex items-center gap-2">
                      <span className="flex h-11 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0a3566] text-[11px] font-extrabold text-[#f7ca14]">
                        {isJastip ? `A${idx + 1}` : 'A'}
                      </span>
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
                              ? 'Beli di mana? (cth: Gacoan Sekaran)'
                              : `Tempat beli ${idx + 1}`
                            : 'Jemput di mana? (cth: FMIPA / Gg. Mangga)'
                        }
                        className="h-11 w-full flex-1 rounded-xl border border-slate-300 bg-[#f8fafc] px-3 text-sm outline-none focus:border-[#0a3566] focus:bg-white"
                      />
                      {idx > 0 ? (
                        <button
                          type="button"
                          onClick={() => setPickupPlaces((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="Hapus tempat"
                          className="flex h-11 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={gpsBusy}
                          onClick={() => handleUseCurrentFor('pickup')}
                          title="Pakai GPS untuk titik jemput"
                          className="anim-press flex h-11 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0a3566] hover:bg-[#e9eff6]"
                        >
                          <LocateFixed className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    {showDrop && (
                      <div className="anim-fade absolute inset-x-0 top-full z-40 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                        {searchingSuggest && suggestions.length === 0 ? (
                          <p className="px-3 py-2 text-[11px] text-slate-500">Mencari sekitar UNNES...</p>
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

              {/* Dropoff B */}
              <div className="relative">
                <div className="flex items-center gap-2">
                  <span className="flex h-11 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f7ca14] text-[11px] font-extrabold text-[#022638]">
                    B
                  </span>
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
                    placeholder="Antar ke mana? (atau link Google Maps)"
                    className="h-11 w-full flex-1 rounded-xl border border-slate-300 bg-[#f8fafc] px-3 text-sm outline-none focus:border-[#0a3566] focus:bg-white"
                  />
                  <button
                    type="button"
                    disabled={gpsBusy}
                    onClick={() => handleUseCurrentFor('dropoff')}
                    title="Pakai lokasi terkini"
                    className="anim-press flex h-11 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700"
                  >
                    <LocateFixed className="h-4 w-4" />
                  </button>
                </div>

                {suggestTarget === 'dropoff' && (searchingSuggest || suggestions.length > 0) && (
                  <div className="anim-fade absolute inset-x-0 top-full z-40 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                    {searchingSuggest && suggestions.length === 0 ? (
                      <p className="px-3 py-2 text-[11px] text-slate-500">Mencari sekitar UNNES...</p>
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

              {/* Quick action chips strip (compact!) */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
                {isJastip && (
                  <button
                    type="button"
                    onClick={() => pickupPlaces.length < 6 && setPickupPlaces((prev) => [...prev, ''])}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#fff6cf] px-2.5 py-1 text-[11px] font-extrabold text-[#755800]"
                  >
                    <Plus className="h-3 w-3" /> Tempat (+2rb)
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSwap}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0a3566]"
                >
                  <ArrowLeftRight className="h-3 w-3" /> Tukar
                </button>
                {(isJastip ? POPULAR_JASTIP_SPOTS.slice(0, 4) : QUICK_SPOTS).map((spot) => (
                  <button
                    key={spot}
                    type="button"
                    onClick={() => {
                      if (isJastip) {
                        setPickupPlaces((prev) => {
                          const emptyIdx = prev.findIndex((p) => !p.trim());
                          if (emptyIdx >= 0) return prev.map((p, i) => (i === emptyIdx ? spot : p));
                          return [...prev, spot].slice(0, 6);
                        });
                      } else if (!pickupPlaces[0]?.trim()) {
                        setPickupPlaces([spot]);
                      } else {
                        setDropoffText(spot);
                      }
                    }}
                    className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-[#e9eff6]"
                  >
                    {spot}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <UnnesMapPicker
                pickup={pickup}
                dropoff={dropoff}
                activeTarget={activeTarget}
                onPickPoint={handlePickPoint}
                onUseGps={() => handleUseCurrentFor(activeTarget)}
                height={260}
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTarget('pickup')}
                  className={`min-w-0 rounded-xl border px-3 py-2 text-left text-xs ${
                    activeTarget === 'pickup' ? 'border-[#0a3566] bg-[#e9eff6]' : 'border-slate-200'
                  }`}
                >
                  <span className="block text-[10px] font-bold text-[#0a3566]">A · {isJastip ? 'Beli' : 'Jemput'}</span>
                  <span className="block truncate font-bold text-[#022638]">{pickup?.label}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTarget('dropoff')}
                  className={`min-w-0 rounded-xl border px-3 py-2 text-left text-xs ${
                    activeTarget === 'dropoff' ? 'border-[#d4a400] bg-[#fff9db]' : 'border-slate-200'
                  }`}
                >
                  <span className="block text-[10px] font-bold text-[#9a7200]">B · Tujuan</span>
                  <span className="block truncate font-bold text-[#022638]">{dropoff?.label}</span>
                </button>
              </div>
            </div>
          )}

          {/* 2. Single Note / Jastip List Field */}
          <div className="space-y-1.5 border-t border-slate-100 pt-3">
            {isJastip ? (
              <>
                <textarea
                  rows={2}
                  required
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Apa yang dititipkan? (cth: Gacoan Lv 2 + Es Teklek)"
                  className="w-full rounded-xl border border-amber-200 bg-[#fffdf4] p-3 text-sm outline-none placeholder:text-slate-400 focus:border-[#0a3566] focus:bg-white"
                />
                <p className="text-[11px] text-[#755800]">
                  Total belanja barang &amp; ongkir akhir diisi jastiper — QRIS dinamis otomatis ikut.
                </p>
              </>
            ) : (
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Catatan opsional untuk driver (cth: bawa helm 1)"
                className="h-10 w-full rounded-xl border border-slate-200 bg-[#f8fafc] px-3 text-xs outline-none placeholder:text-slate-400 focus:border-[#0a3566] focus:bg-white"
              />
            )}
          </div>

          {/* 3. Schedule + Zone + Payment Controls */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setScheduledEnabled((v) => {
                    const next = !v;
                    if (!next) setScheduledAt('');
                    return next;
                  });
                }}
                className={`anim-press inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[11px] font-bold ${
                  scheduledEnabled
                    ? 'border-[#0a3566] bg-[#0a3566] text-[#f7ca14]'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-[#e9eff6]'
                }`}
              >
                <CalendarClock className="h-3.5 w-3.5" />
                {scheduledEnabled ? 'Dijadwalkan' : 'Jadwalkan nanti'}
              </button>
              {scheduledEnabled && (
                <input
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className="h-8 min-w-[180px] flex-1 rounded-full border border-[#0a3566]/30 bg-white px-3 text-[11px] font-semibold outline-none focus:border-[#0a3566]"
                />
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              {mode === 'manual' ? (
                <div ref={zoneMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setZoneMenuOpen((v) => !v)}
                    className="anim-press inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-[11px] font-bold text-[#022638] hover:border-[#0a3566]/30"
                  >
                    <MapPin className="h-3.5 w-3.5 text-[#0a3566]" />
                    <span>{selectedZone?.area_group}</span>
                    <ChevronDown className={`h-3.5 w-3.5 text-slate-500 transition-transform ${zoneMenuOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {zoneMenuOpen && (
                    <div className="anim-dialog absolute bottom-full left-0 z-40 mb-1.5 max-h-56 w-64 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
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
                              active ? 'bg-[#0a3566] text-white' : 'text-[#022638] hover:bg-slate-100'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-1.5">
                              {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#f7ca14]" />}
                              <span className="truncate font-bold">{z.name}</span>
                            </span>
                            <span className={`num shrink-0 font-extrabold ${active ? 'text-[#f7ca14]' : 'text-[#0a3566]'}`}>
                              ~{fmtRp(isJastip ? z.jastip_fee : z.base_fare)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <span className="num inline-flex h-9 items-center gap-1 rounded-xl bg-[#e9eff6] px-3 text-[11px] font-bold text-[#0a3566]">
                  <MapPin className="h-3.5 w-3.5" /> {distanceKm} km
                </span>
              )}

              <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('qris')}
                  className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 transition-colors ${
                    paymentMethod === 'qris' ? 'bg-white text-[#0a3566] shadow-2xs' : 'text-slate-500'
                  }`}
                >
                  <QrCode className="h-3.5 w-3.5" /> QRIS
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cod')}
                  className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 transition-colors ${
                    paymentMethod === 'cod' ? 'bg-white text-[#0a3566] shadow-2xs' : 'text-slate-500'
                  }`}
                >
                  <Wallet className="h-3.5 w-3.5" /> Tunai
                </button>
              </div>
            </div>
          </div>

          {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}
          {geoInfo && (
            <GeoHelpNotice
              info={geoInfo}
              compact
              onRetry={() => handleUseCurrentFor(lastGpsTarget)}
              onDismiss={() => setGeoInfo(null)}
            />
          )}
          </div>

          {/* Sticky Footer: Calm Reference Price + Express CTA */}
          <div className="shrink-0 space-y-2 border-t border-slate-100 bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[#022638]">
                  Acuan {isJastip ? 'jasa' : 'ongkir'}
                  {extraStops > 0 ? ` (+${extraStops} tempat)` : ''}
                </div>
                <p className="truncate text-[10px] text-slate-500">
                  Harga estimasi — tarif akhir disepakati bersama driver
                </p>
              </div>
              <span className="num shrink-0 text-lg font-extrabold leading-none text-[#0a3566]">
                ~{fmtRp(serviceFee)}
              </span>
            </div>

            <button
              type="submit"
              disabled={busy || sameMapPoint}
              className="anim-press flex h-12 w-full items-center justify-center rounded-2xl bg-[#0a3566] px-5 text-sm font-extrabold text-[#f7ca14] shadow-lg shadow-[#0a3566]/18 hover:bg-[#022638] disabled:opacity-50"
            >
              {busy ? 'Mengirim...' : 'Lanjut konfirmasi'}
            </button>
          </div>
        </form>

        {/* Pre-submit Confirmation Dialog (prevent accidental taps) */}
        {confirmOpen && (
          <div className="anim-fade absolute inset-0 z-50 flex items-center justify-center bg-[#022638]/65 p-4 backdrop-blur-[2px]">
            <div className="anim-dialog w-full max-w-sm space-y-3.5 rounded-3xl bg-white p-5 text-[#022638] shadow-2xl">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#e9eff6] px-2.5 py-0.5 text-[10px] font-extrabold text-[#0a3566]">
                  {isJastip ? <ShoppingBag className="h-3 w-3 text-[#d4a400]" /> : <Bike className="h-3 w-3" />}
                  Konfirmasi {isJastip ? 'Jastip' : 'Anjem'}
                </span>
                <h3 className="text-base font-extrabold">Sudah yakin dengan pesananmu?</h3>
              </div>

              <div className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-[#f8fafc] p-3.5 text-xs">
                <div className="relative pl-5">
                  <span className="absolute bottom-2 left-[5px] top-2.5 border-l-2 border-dashed border-slate-300" aria-hidden="true" />
                  <div className="relative pb-2">
                    <span className="absolute -left-5 top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#0a3566] text-[8px] font-extrabold text-[#f7ca14]">A</span>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      {isJastip ? 'Beli di' : 'Jemput'}
                    </span>
                    <span className="font-bold text-[#022638]">
                      {(mode === 'map' ? pickup?.label : pickupPlaces.filter((p) => p.trim()).join(' · ')) || '-'}
                    </span>
                  </div>
                  <div className="relative">
                    <span className="absolute -left-5 top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#f7ca14] text-[8px] font-extrabold text-[#022638]">B</span>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">Antar ke</span>
                    <span className="font-bold text-[#022638]">
                      {(mode === 'map' ? dropoff?.label : dropoffText) || '-'}
                    </span>
                  </div>
                </div>
                {scheduledEnabled && scheduledAt && (
                  <div className="border-t border-slate-200/80 pt-2">
                    <span className="block text-[10px] font-bold uppercase text-slate-400">Jadwal booking</span>
                    <span className="font-bold text-[#0a3566]">
                      {new Date(scheduledAt).toLocaleString('id-ID', {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </span>
                  </div>
                )}
                {note.trim() && (
                  <div className="border-t border-slate-200/80 pt-2">
                    <span className="block text-[10px] font-bold uppercase text-slate-400">Catatan</span>
                    <span className="text-slate-700">{note.trim()}</span>
                  </div>
                )}
                <div className="flex items-end justify-between border-t border-slate-200/80 pt-2.5">
                  <div>
                    <span className="block text-slate-600">
                      {paymentMethod === 'qris' ? 'QRIS Dinamis' : 'Tunai (COD)'}
                      {distanceKm > 0 ? ` · ${distanceKm} km` : ` · ${selectedZone?.area_group}`}
                    </span>
                    <span className="block text-[10px] text-slate-400">
                      Harga acuan · akhir disepakati driver
                    </span>
                  </div>
                  <strong className="num text-base font-extrabold text-[#0a3566]">~{fmtRp(serviceFee)}</strong>
                </div>
              </div>

              <p className="rounded-xl border border-amber-200 bg-[#fffdf2] px-3 py-2 text-[11px] leading-relaxed text-[#755800]">
                Setelah terkirim, pembatalan baru dibuka setelah <strong>1 menit 15 detik</strong>.
              </p>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmOpen(false)}
                  className="anim-press h-10 flex-1 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Ubah dulu
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConfirmSubmit}
                  className="anim-press h-10 flex-1 rounded-xl bg-[#0a3566] text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638] disabled:opacity-60"
                >
                  {busy ? 'Mengirim...' : 'Ya, pesan'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
