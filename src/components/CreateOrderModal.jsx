import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  Bike,
  Bookmark,
  CalendarClock,
  Check,
  ChevronDown,
  Clock,
  LocateFixed,
  Map,
  MapPin,
  MessageCircle,
  Plus,
  QrCode,
  ShoppingBag,
  Sparkles,
  Trash2,
  Wallet,
  X
} from 'lucide-react';
import {
  calculateOrderEstimate,
  containsWaOrPhone,
  DEFAULT_ZONES,
  estimateEtaMinutes,
  extractGmapsUrl,
  fmtRp,
  isGacoanPlace,
  isShortGmapsUrl,
  parseGmapsCoords,
  parseGmapsRoute,
  QUICK_ROUTE_TEMPLATES,
  resolveGmapsInput,
  searchUnnesPlaces,
  UNNES_SPOTS,
  WA_IN_NOTES_ERROR
} from '../data/unnes';
import { requestCurrentPosition } from '../lib/geo';
import { fetchOpenPos, savePlace } from '../lib/nesstipApi';
import { GeoHelpNotice } from './GeoHelpNotice';
import { SlidingSegmented } from './SlidingSegmented';
import { UnnesMapPicker } from './UnnesMapPicker';

const ZONE_FRIENDLY_NAME = {
  Inti: 'Kampus UNNES',
  Sekaran: 'Sekaran / Banaran',
  Gunungpati: 'Patemon / Gunungpati',
  Sekitar: 'Nowosari / Sampangan',
  Luar: 'Ungaran / Tembalang',
  Stasiun: 'Stasiun Semarang'
};

export function CreateOrderModal({
  open,
  initialType = 'anjem',
  initialOrder = null,
  zones = DEFAULT_ZONES,
  profile = null,
  savedPlaces = [],
  onSavedPlacesChange,
  onOpenPo,
  onClose,
  onSubmit,
  onToast
}) {
  const zoneList = Array.isArray(zones) && zones.length ? zones : DEFAULT_ZONES;
  const [serviceType, setServiceType] = useState(initialType);
  const [mode, setMode] = useState('manual'); // 'manual' | 'map'
  const [zoneId, setZoneId] = useState(zoneList[0]?.id || 'kampus');
  const [manualZoneSelected, setManualZoneSelected] = useState(false);
  const [zoneMenuOpen, setZoneMenuOpen] = useState(false);
  const zoneMenuRef = useRef(null);

  const [pickupPlaces, setPickupPlaces] = useState(['']);
  const [dropoffText, setDropoffText] = useState('');

  const [suggestTarget, setSuggestTarget] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [searchingSuggest, setSearchingSuggest] = useState(false);
  const [mapsResolving, setMapsResolving] = useState(null);
  const debounceRef = useRef(null);
  const mapsReqRef = useRef(0);

  const [activeTarget, setActiveTarget] = useState('pickup');
  const [pickup, setPickup] = useState(UNNES_SPOTS[1]);
  const [dropoff, setDropoff] = useState(UNNES_SPOTS[7]);
  const [geocodedPickup, setGeocodedPickup] = useState(null);
  const [geocodedDropoff, setGeocodedDropoff] = useState(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [geoInfo, setGeoInfo] = useState(null);
  const [lastGpsTarget, setLastGpsTarget] = useState('pickup');

  const [note, setNote] = useState('');
  const [scheduledEnabled, setScheduledEnabled] = useState(false);
  const [scheduledAt, setScheduledAt] = useState('');
  const [showQuickSave, setShowQuickSave] = useState(false);
  const [quickSaveTarget, setQuickSaveTarget] = useState('pickup');
  const [quickSaveLabel, setQuickSaveLabel] = useState('');
  const [quickSaveBusy, setQuickSaveBusy] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('qris');
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState('');
  const [activeGacoanPools, setActiveGacoanPools] = useState([]);
  const [checkingGacoan, setCheckingGacoan] = useState(false);

  // Escape menutup dialog konfirmasi terlebih dulu, lalu modal utama
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key !== 'Escape' || busy) return;
      if (confirmOpen) setConfirmOpen(false);
      else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, confirmOpen, busy, onClose]);

  const getMinScheduleLocal = () => {
    const d = new Date(Date.now() + 5 * 60_000);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirmOpen(false);
    setGeoInfo(null);
    setZoneMenuOpen(false);
    setSuggestions([]);
    setSuggestTarget(null);
    setShowQuickSave(false);
    setQuickSaveLabel('');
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
    setManualZoneSelected(false);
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

  const isJastip = serviceType === 'jastip';
  const extraStops = isJastip ? Math.max(0, pickupPlaces.length - 1) : 0;
  const hasBlockedPhone =
    containsWaOrPhone(note) ||
    pickupPlaces.some((p) => containsWaOrPhone(p)) ||
    containsWaOrPhone(dropoffText) ||
    (mode === 'map' && (containsWaOrPhone(pickup?.label) || containsWaOrPhone(dropoff?.label)));
  const isGacoanOrder = isJastip && (
    isGacoanPlace(mode === 'map' ? pickup?.label : pickupPlaces.join(' ')) ||
    isGacoanPlace(note)
  );

  useEffect(() => {
    if (!open || !isGacoanOrder) {
      setActiveGacoanPools([]);
      return undefined;
    }
    let active = true;
    setCheckingGacoan(true);
    fetchOpenPos()
      .then((res) => {
        if (!active) return;
        const nowMs = Date.now();
        const found = (res?.pools || []).filter(
          (p) =>
            p.status === 'open' &&
            new Date(p.closes_at || 0).getTime() > nowMs &&
            isGacoanPlace(`${p.place_name || ''} ${p.note || ''}`)
        );
        setActiveGacoanPools(found);
      })
      .catch(() => {
        if (active) setActiveGacoanPools([]);
      })
      .finally(() => {
        if (active) setCheckingGacoan(false);
      });
    return () => {
      active = false;
    };
  }, [open, isGacoanOrder]);

  if (!open) return null;

  const handleGoGacoanOpenPo = () => {
    const firstPool = activeGacoanPools[0];
    onClose?.();
    onOpenPo?.({ poolId: firstPool?.id || '', search: firstPool ? '' : 'Gacoan' });
    onToast?.(
      firstPool
        ? `Diarahkan ke Open PO ${firstPool.place_name}.`
        : 'Diarahkan ke Open PO — cek atau tunggu ada yang buka PO Gacoan.',
      'info'
    );
  };

  const effectivePickup = mode === 'map' ? pickup : geocodedPickup;
  const effectiveDropoff = mode === 'map' ? dropoff : geocodedDropoff;
  const estimate = calculateOrderEstimate({
    serviceType,
    mode,
    pickup: effectivePickup,
    dropoff: effectiveDropoff,
    pickupText: pickupPlaces.join(' '),
    dropoffText,
    zones: zoneList,
    zoneId,
    manualZoneSelected,
    extraStops
  });
  const distanceKm = estimate.distanceKm;
  const sameMapPoint = mode === 'map' && distanceKm === 0;
  const serviceFee = estimate.serviceFee;
  const resolvedZoneId = estimate.zoneId;
  const selectedZone = zoneList.find((z) => z.id === resolvedZoneId) || zoneList[0];
  const zoneLabel = ZONE_FRIENDLY_NAME[selectedZone?.area_group] || selectedZone?.area_group || 'Sekitar UNNES';

  const applyDetectedPoint = (targetKey, point) => {
    const cleanPoint = {
      lat: Number(point.lat),
      lng: Number(point.lng),
      label: point.label || 'Titik dari link Maps',
      area: point.area || 'Area UNNES'
    };
    if (targetKey === 'dropoff') {
      setGeocodedDropoff(cleanPoint);
      setDropoff(cleanPoint);
      if (cleanPoint.label && cleanPoint.label !== 'Titik dari link Maps') {
        setDropoffText(cleanPoint.label);
      }
    } else {
      const idx = Number(String(targetKey).split('_')[1] || 0);
      setGeocodedPickup(cleanPoint);
      setPickup(cleanPoint);
      if (cleanPoint.label && cleanPoint.label !== 'Titik dari link Maps') {
        setPickupPlaces((prev) => prev.map((p, i) => (i === idx ? cleanPoint.label : p)));
      }
    }
  };

  const triggerAutoSuggest = (targetKey, value) => {
    clearTimeout(debounceRef.current);
    const raw = String(value || '').trim();
    const detectedUrl = extractGmapsUrl(raw);
    const isDrop = targetKey === 'dropoff';

    // 1. Instant local route detection (/maps/dir/...)
    const localRoute = parseGmapsRoute(raw);
    if (localRoute) {
      setSuggestTarget(null);
      setSuggestions([]);
      setSearchingSuggest(false);
      if (localRoute.origin?.lat != null && localRoute.origin?.lng != null) {
        applyDetectedPoint('pickup_0', localRoute.origin);
      } else if (localRoute.origin?.label) {
        setPickupPlaces((prev) => prev.map((p, i) => (i === 0 ? localRoute.origin.label : p)));
      }
      if (localRoute.destination?.lat != null && localRoute.destination?.lng != null) {
        applyDetectedPoint('dropoff', localRoute.destination);
      } else if (localRoute.destination?.label) {
        setDropoffText(localRoute.destination.label);
      }
      onToast?.('Rute dari link Google Maps terdeteksi.', 'success');
      return;
    }

    // 2. Instant local coordinate detection (full URL or raw "lat, lng")
    const parsed = parseGmapsCoords(raw);
    if (parsed) {
      applyDetectedPoint(targetKey, parsed);
      setSuggestTarget(null);
      setSuggestions([]);
      setSearchingSuggest(false);
      setMapsResolving(null);
      onToast?.(
        parsed.label && parsed.label !== 'Titik dari link Maps'
          ? `Lokasi terdeteksi: ${parsed.label}`
          : 'Koordinat dari link Google Maps terdeteksi.',
        'success'
      );
      return;
    }

    // 3. Short link (maps.app.goo.gl, goo.gl/maps) or /maps/place/ without inline coords -> resolve via API
    if (detectedUrl && (isShortGmapsUrl(detectedUrl) || /\/maps\//i.test(detectedUrl))) {
      const reqId = ++mapsReqRef.current;
      setSuggestTarget(null);
      setSuggestions([]);
      setSearchingSuggest(false);
      setMapsResolving(isDrop ? 'dropoff' : 'pickup');
      resolveGmapsInput(raw)
        .then(async (res) => {
          if (mapsReqRef.current !== reqId) return;
          if (!res?.ok) {
            onToast?.('Link Google Maps belum terbaca otomatis. Coba pilih dari pencarian atau peta.', 'warning');
            return;
          }
          if (res.isRoute && res.origin && res.destination) {
            let resolvedOrigin = res.origin;
            let resolvedDest = res.destination;
            if (resolvedOrigin.lat == null && resolvedOrigin.label) {
              const hits = await searchUnnesPlaces(resolvedOrigin.label);
              if (hits[0]) resolvedOrigin = { ...hits[0], label: resolvedOrigin.label };
            }
            if (resolvedDest.lat == null && resolvedDest.label) {
              const hits = await searchUnnesPlaces(resolvedDest.label);
              if (hits[0]) resolvedDest = { ...hits[0], label: resolvedDest.label };
            }
            if (resolvedOrigin.lat != null) applyDetectedPoint('pickup_0', resolvedOrigin);
            else if (resolvedOrigin.label) setPickupPlaces((prev) => prev.map((p, i) => (i === 0 ? resolvedOrigin.label : p)));
            if (resolvedDest.lat != null) applyDetectedPoint('dropoff', resolvedDest);
            else if (resolvedDest.label) setDropoffText(resolvedDest.label);
            onToast?.('Rute lengkap (jemput → tujuan) dari Google Maps terdeteksi.', 'success');
            return;
          }
          if (res.lat != null && res.lng != null) {
            applyDetectedPoint(targetKey, res);
            onToast?.(
              res.label && res.label !== 'Titik dari link Maps'
                ? `Lokasi terdeteksi: ${res.label}`
                : 'Koordinat dari link Google Maps terdeteksi.',
              'success'
            );
            return;
          }
          if (res.label) {
            const hits = await searchUnnesPlaces(res.label);
            if (hits[0]) {
              applyDetectedPoint(targetKey, { ...hits[0], label: res.label });
              onToast?.(`Lokasi terdeteksi: ${res.label}`, 'success');
              return;
            }
          }
          onToast?.('Koordinat tidak ditemukan di link Maps tersebut.', 'warning');
        })
        .finally(() => {
          if (mapsReqRef.current === reqId) setMapsResolving(null);
        });
      return;
    }

    setMapsResolving(null);
    if (raw.length < 2) {
      setSuggestions([]);
      setSearchingSuggest(false);
      return;
    }

    setSuggestTarget(targetKey);
    setSearchingSuggest(true);
    debounceRef.current = setTimeout(async () => {
      const results = await searchUnnesPlaces(raw);
      setSuggestions(results);
      setSearchingSuggest(false);
    }, 280);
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
        if (!silentNotice) onToast?.('Tujuan diisi ke lokasimu sekarang.', 'success');
      } else {
        setPickupPlaces((prev) => prev.map((p, i) => (i === 0 ? point.label : p)));
        setPickup(point);
        setGeocodedPickup(point);
        if (!silentNotice) onToast?.('Titik jemput diisi ke lokasimu sekarang.', 'success');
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

  const applySavedPlace = (sp) => {
    const pt = {
      label: sp.address,
      area: sp.area || sp.label,
      lat: Number(sp.lat) || undefined,
      lng: Number(sp.lng) || undefined
    };
    const needPickup = !(pickupPlaces[0] || '').trim();
    if (needPickup) {
      setPickupPlaces((prev) => prev.map((p, i) => (i === 0 ? sp.address : p)));
      if (pt.lat && pt.lng) {
        setPickup(pt);
        setGeocodedPickup(pt);
      }
      onToast?.(`Titik jemput diisi: ${sp.label}`, 'success');
    } else {
      setDropoffText(sp.address);
      if (pt.lat && pt.lng) {
        setDropoff(pt);
        setGeocodedDropoff(pt);
      }
      onToast?.(`Tujuan diisi: ${sp.label}`, 'success');
    }
    setError('');
  };

  const applyRouteTemplate = async (tpl) => {
    setServiceType(tpl.service_type);
    setDropoffText(tpl.dropoff);
    const matchZone = zoneList.find((z) => z.id === tpl.zone_id);
    if (matchZone) {
      setZoneId(matchZone.id);
      setManualZoneSelected(true);
    }
    const dSpot = UNNES_SPOTS.find((s) => s.label === tpl.dropoff);
    if (dSpot) {
      setDropoff(dSpot);
      setGeocodedDropoff(dSpot);
    }
    setError('');

    if (tpl.useCurrentPickup) {
      const alreadyGps = geocodedPickup?.area === 'GPS' || pickup?.area === 'GPS';
      const hasCustomPickup = Boolean((pickupPlaces[0] || '').trim());
      if (!alreadyGps && !hasCustomPickup) {
        onToast?.('Mendeteksi lokasi jemput terkini (GPS)...', 'info');
        const res = await handleUseCurrentFor('pickup', { silentNotice: true });
        if (res.ok) {
          onToast?.(`Tujuan ${tpl.dropoff} · Jemput di lokasimu sekarang.`, 'success');
        } else {
          onToast?.('GPS tidak tersedia — isi titik jemput manual ya.', 'warning');
        }
      } else if (!alreadyGps && hasCustomPickup) {
        onToast?.(`Tujuan diisi: ${tpl.dropoff}. Titik jemput tetap dipertahankan.`, 'success');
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
  };

  const handleQuickSavePlace = async () => {
    const isA = quickSaveTarget === 'pickup';
    const addr = (isA ? (mode === 'map' ? pickup?.label : pickupPlaces[0]) : (mode === 'map' ? dropoff?.label : dropoffText)) || '';
    const pt = isA ? (geocodedPickup || pickup) : (geocodedDropoff || dropoff);
    if (!quickSaveLabel.trim() || !addr.trim()) {
      onToast?.('Isi nama singkat & pastikan alamatnya sudah terisi.', 'warning');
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
        kind: /kos|rumah|home/i.test(quickSaveLabel)
          ? 'home'
          : /kampus|fmipa|fbs|ft|feb|fis|fik|rektorat/i.test(quickSaveLabel)
            ? 'campus'
            : 'other'
      });
      onSavedPlacesChange?.((prev) => [
        saved,
        ...prev.filter((p) => p.id !== saved.id && p.label.toLowerCase() !== saved.label.toLowerCase())
      ]);
      setQuickSaveLabel('');
      setShowQuickSave(false);
      onToast?.(`"${saved.label}" disimpan untuk pesan cepat berikutnya.`, 'success');
    } catch (err) {
      onToast?.(err?.message || 'Gagal menyimpan alamat.', 'error');
    } finally {
      setQuickSaveBusy(false);
    }
  };

  const validateBeforeConfirm = (e) => {
    e.preventDefault();
    if (isGacoanOrder) {
      handleGoGacoanOpenPo();
      return;
    }
    const cleanedPlaces = pickupPlaces.map((p) => p.trim()).filter(Boolean);
    const finalPickupLabel = mode === 'map'
      ? (isJastip && cleanedPlaces.length > 1 ? cleanedPlaces.join(' · ') : (pickup?.label || '').trim())
      : cleanedPlaces.join(' · ');
    const finalDropoffLabel = (mode === 'map' ? dropoff?.label : dropoffText).trim();

    if (!finalPickupLabel || !finalDropoffLabel) {
      setError(
        isJastip
          ? 'Isi tempat beli dan tujuan antar dulu ya.'
          : 'Isi titik jemput dan tujuan dulu ya.'
      );
      return;
    }
    if (sameMapPoint) {
      setError('Titik jemput dan tujuan masih sama. Geser salah satu pin.');
      return;
    }
    if (isJastip && !note.trim()) {
      setError('Tulis barang atau makanan yang ingin dititipkan.');
      return;
    }
    if (
      containsWaOrPhone(note) ||
      containsWaOrPhone(finalPickupLabel) ||
      containsWaOrPhone(finalDropoffLabel)
    ) {
      setError(WA_IN_NOTES_ERROR);
      return;
    }
    if (scheduledEnabled) {
      if (!scheduledAt) {
        setError('Pilih tanggal & jam penjadwalan, atau matikan Jadwalkan nanti.');
        return;
      }
      const schedMs = new Date(scheduledAt).getTime();
      if (Number.isNaN(schedMs) || schedMs < Date.now() + 5 * 60_000) {
        setError('Waktu penjadwalan minimal 5 menit dari sekarang.');
        return;
      }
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

    if (
      containsWaOrPhone(note) ||
      containsWaOrPhone(finalPickupLabel) ||
      containsWaOrPhone(finalDropoffLabel)
    ) {
      setConfirmOpen(false);
      setError(WA_IN_NOTES_ERROR);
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

  const pickupSummary = (mode === 'map' ? pickup?.label : pickupPlaces.filter((p) => p.trim()).join(' · ')) || '-';
  const dropoffSummary = (mode === 'map' ? dropoff?.label : dropoffText) || '-';

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
      className="anim-fade fixed inset-0 z-50 flex items-end justify-center bg-[#022638]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div className="anim-dialog flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-[#f7f9fc] shadow-2xl sm:rounded-3xl">
        {/* Clean Minimal Header */}
        <div className="shrink-0 border-b border-slate-200/75 bg-white px-5 pb-3 pt-2.5 sm:pt-4">
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-slate-200 sm:hidden" aria-hidden="true" />
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[17px] font-extrabold tracking-tight text-[#022638]">
              {initialOrder ? 'Pesan Lagi' : 'Buat Pesanan'}
            </h2>
            <div className="flex items-center gap-2">
              <div className="w-[144px] shrink-0">
                <SlidingSegmented
                  size="sm"
                  rounded="full"
                  ariaLabel="Mode pilih lokasi"
                  value={mode}
                  onChange={setMode}
                  tone={mode === 'map' ? 'navy' : 'light'}
                  options={[
                    { value: 'manual', label: 'Ketik' },
                    { value: 'map', label: 'Peta', icon: Map }
                  ]}
                />
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup"
                className="anim-press flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-[#022638]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <form onSubmit={validateBeforeConfirm} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
            {/* 1. Service Picker (clean 2-card choice) */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setServiceType('anjem');
                  setPickupPlaces((prev) => [prev[0] || '']);
                  setError('');
                }}
                className={`anim-press flex items-center gap-2.5 rounded-2xl border p-3 text-left transition-colors ${
                  !isJastip
                    ? 'border-[#0a3566] bg-[#0a3566] text-white shadow-sm'
                    : 'border-slate-200 bg-white text-[#022638] hover:border-slate-300'
                }`}
              >
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${!isJastip ? 'bg-white/15 text-[#f7ca14]' : 'bg-[#eef3f8] text-[#0a3566]'}`}>
                  <Bike key={!isJastip ? 'bike-on' : 'bike-off'} className={`h-4 w-4 ${!isJastip ? 'anim-icon-pop' : ''}`} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-extrabold leading-tight">Anjem</span>
                  <span className={`num block text-[11px] font-medium ${!isJastip ? 'text-blue-100' : 'text-slate-500'}`}>
                    mulai 7rb
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setServiceType('jastip');
                  setError('');
                }}
                className={`anim-press flex items-center gap-2.5 rounded-2xl border p-3 text-left transition-colors ${
                  isJastip
                    ? 'border-[#f7ca14] bg-[#f7ca14] text-[#022638] shadow-sm'
                    : 'border-slate-200 bg-white text-[#022638] hover:border-slate-300'
                }`}
              >
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${isJastip ? 'bg-[#022638]/10 text-[#022638]' : 'bg-[#fff6cf] text-[#9a7200]'}`}>
                  <ShoppingBag key={isJastip ? 'bag-on' : 'bag-off'} className={`h-4 w-4 ${isJastip ? 'anim-icon-pop' : ''}`} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-extrabold leading-tight">Jastip</span>
                  <span className={`num block text-[11px] font-medium ${isJastip ? 'text-[#022638]/75' : 'text-slate-500'}`}>
                    jasa 6rb
                  </span>
                </span>
              </button>
            </div>

            {/* 2. Unified Route Card (Gojek/Grab style — clear labels, zero clutter) */}
            {mode === 'manual' ? (
              <div className="space-y-2.5">
                <div className="relative rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                  {/* Pickup Stops */}
                  <div className="space-y-2.5">
                    {pickupPlaces.map((val, idx) => {
                      const key = `pickup_${idx}`;
                      const showDrop = suggestTarget === key && (searchingSuggest || suggestions.length > 0);
                      return (
                        <div key={key} className="relative">
                          <div className="flex items-center gap-3">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0a3566] text-[10px] font-extrabold text-[#f7ca14]">
                              {isJastip && pickupPlaces.length > 1 ? `A${idx + 1}` : 'A'}
                            </span>
                            <div className="min-w-0 flex-1">
                              <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">
                                {isJastip ? (idx === 0 ? 'Beli di mana?' : `Tempat beli ${idx + 1}`) : 'Jemput di mana?'}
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
                                    ? 'cth: Warung Makan / Kopi Kenangan / Indomaret'
                                    : 'cth: FMIPA / Kos Gg. Mangga'
                                }
                                className="h-7 w-full bg-transparent text-sm font-semibold text-[#022638] outline-none placeholder:font-normal placeholder:text-slate-400"
                              />
                            </div>
                            {idx > 0 ? (
                              <button
                                type="button"
                                onClick={() => setPickupPlaces((prev) => prev.filter((_, i) => i !== idx))}
                                aria-label="Hapus tempat beli"
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-rose-500 hover:bg-rose-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={gpsBusy}
                                onClick={() => handleUseCurrentFor('pickup')}
                                title="Gunakan lokasi GPS saat ini"
                                className="anim-press inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-[#eef3f8] px-2.5 text-[11px] font-extrabold text-[#0a3566] hover:bg-[#dce6f2] disabled:opacity-60"
                              >
                                <LocateFixed className="h-3.5 w-3.5" />
                                <span>{gpsBusy && lastGpsTarget === 'pickup' ? '...' : 'GPS'}</span>
                              </button>
                            )}
                          </div>

                          {mapsResolving === 'pickup' && idx === 0 && (
                            <p className="mt-1.5 flex items-center gap-1.5 pl-9 text-[10.5px] font-bold text-[#0a3566]">
                              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#0a3566]" />
                              Mendeteksi lokasi dari link Google Maps...
                            </p>
                          )}

                          {showDrop && (
                            <div className="anim-fade absolute inset-x-0 top-full z-40 mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                              {searchingSuggest && suggestions.length === 0 ? (
                                <p className="px-3.5 py-2.5 text-xs text-slate-500">Mencari sekitar UNNES...</p>
                              ) : (
                                suggestions.map((item) => (
                                  <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => applySuggestion(key, item)}
                                    className="flex w-full items-start gap-2.5 border-b border-slate-100 px-3.5 py-2.5 text-left text-xs last:border-b-0 hover:bg-[#f1f5f9]"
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
                  </div>

                  {/* Clean Divider + Swap button */}
                  <div className="relative my-3 flex items-center pl-9">
                    <div className="h-px flex-1 bg-slate-200" />
                    <button
                      type="button"
                      onClick={handleSwap}
                      title="Tukar titik jemput dan tujuan"
                      aria-label="Tukar titik jemput dan tujuan"
                      className="anim-press ml-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-[#f8fafc] text-[#0a3566] hover:bg-[#eef3f8]"
                    >
                      <ArrowUpDown className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Dropoff B */}
                  <div className="relative">
                    <div className="flex items-center gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f7ca14] text-[10px] font-extrabold text-[#022638]">
                        B
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">
                          Antar ke mana?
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
                          placeholder="Tujuan atau tempel link Google Maps"
                          className="h-7 w-full bg-transparent text-sm font-semibold text-[#022638] outline-none placeholder:font-normal placeholder:text-slate-400"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={gpsBusy}
                        onClick={() => handleUseCurrentFor('dropoff')}
                        title="Gunakan lokasi GPS sebagai tujuan"
                        className="anim-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-60"
                      >
                        <LocateFixed className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {mapsResolving === 'dropoff' && (
                      <p className="mt-1.5 flex items-center gap-1.5 pl-9 text-[10.5px] font-bold text-[#0a3566]">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#0a3566]" />
                        Mendeteksi lokasi dari link Google Maps...
                      </p>
                    )}

                    {suggestTarget === 'dropoff' && (searchingSuggest || suggestions.length > 0) && (
                      <div className="anim-fade absolute inset-x-0 top-full z-40 mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                        {searchingSuggest && suggestions.length === 0 ? (
                          <p className="px-3.5 py-2.5 text-xs text-slate-500">Mencari sekitar UNNES...</p>
                        ) : (
                          suggestions.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => applySuggestion('dropoff', item)}
                              className="flex w-full items-start gap-2.5 border-b border-slate-100 px-3.5 py-2.5 text-left text-xs last:border-b-0 hover:bg-[#fff9db]"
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

                  {/* Subtle multi-stop link (only in Jastip) */}
                  {isJastip && pickupPlaces.length < 6 && (
                    <button
                      type="button"
                      onClick={() => setPickupPlaces((prev) => [...prev, ''])}
                      className="mt-3 inline-flex items-center gap-1 rounded-full bg-[#fff6cf] px-3 py-1 text-[11px] font-extrabold text-[#755800] hover:bg-[#ffefb0]"
                    >
                      <Plus className="h-3 w-3" /> Tambah tempat beli (+Rp 2rb)
                    </button>
                  )}
                </div>

                {/* Single Calm Row: Saved Places + Popular Routes + Quick Save */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
                    {savedPlaces.map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => applySavedPlace(sp)}
                        className="anim-press inline-flex shrink-0 items-center gap-1 rounded-full border border-[#0a3566]/20 bg-white px-2.5 py-1 text-[11px] font-bold text-[#022638] hover:border-[#0a3566]"
                      >
                        <Bookmark className="h-3 w-3 text-[#0a3566]" />
                        <span className="max-w-[110px] truncate">{sp.label}</span>
                      </button>
                    ))}
                    {QUICK_ROUTE_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => applyRouteTemplate(tpl)}
                        className="anim-press inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0a3566] hover:border-[#0a3566]"
                      >
                        <Sparkles className="h-3 w-3 text-[#d4a400]" />
                        <span>{tpl.label}</span>
                        <span className="num text-[10px] text-slate-400">~{tpl.tag}</span>
                      </button>
                    ))}
                    {profile?.id && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuickSaveTarget(dropoffText.trim() && !pickupPlaces[0]?.trim() ? 'dropoff' : pickupPlaces[0]?.trim() ? 'pickup' : 'dropoff');
                          setShowQuickSave((v) => !v);
                        }}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-dashed border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-500 hover:border-[#0a3566] hover:text-[#0a3566]"
                      >
                        <Plus className="h-3 w-3" /> Simpan alamat
                      </button>
                    )}
                  </div>

                  {showQuickSave && (
                    <div className="anim-fade flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-2">
                      <select
                        value={quickSaveTarget}
                        onChange={(e) => setQuickSaveTarget(e.target.value)}
                        aria-label="Pilih titik yang disimpan"
                        className="h-8 rounded-lg border border-slate-200 bg-[#f8fafc] px-2 text-[11px] font-bold text-[#0a3566] outline-none"
                      >
                        <option value="pickup">Titik A</option>
                        <option value="dropoff">Titik B</option>
                      </select>
                      <input
                        value={quickSaveLabel}
                        onChange={(e) => setQuickSaveLabel(e.target.value)}
                        maxLength={40}
                        placeholder="Nama singkat (cth: Kos)"
                        className="h-8 min-w-[120px] flex-1 rounded-lg border border-slate-200 bg-[#f8fafc] px-2.5 text-[11px] outline-none focus:border-[#0a3566] focus:bg-white"
                      />
                      <button
                        type="button"
                        disabled={quickSaveBusy}
                        onClick={handleQuickSavePlace}
                        className="anim-press inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[#0a3566] px-3 text-[11px] font-extrabold text-[#f7ca14] disabled:opacity-60"
                      >
                        <Check className="h-3 w-3" /> Simpan
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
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
                    className={`min-w-0 rounded-2xl border bg-white px-3 py-2 text-left text-xs ${
                      activeTarget === 'pickup' ? 'border-[#0a3566] ring-2 ring-[#0a3566]/10' : 'border-slate-200'
                    }`}
                  >
                    <span className="block text-[10px] font-bold text-[#0a3566]">A · {isJastip ? 'Beli di' : 'Jemput'}</span>
                    <span className="block truncate font-bold text-[#022638]">{pickup?.label}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTarget('dropoff')}
                    className={`min-w-0 rounded-2xl border bg-white px-3 py-2 text-left text-xs ${
                      activeTarget === 'dropoff' ? 'border-[#d4a400] ring-2 ring-[#f7ca14]/25' : 'border-slate-200'
                    }`}
                  >
                    <span className="block text-[10px] font-bold text-[#9a7200]">B · Tujuan</span>
                    <span className="block truncate font-bold text-[#022638]">{dropoff?.label}</span>
                  </button>
                </div>
              </div>
            )}

            {/* 3. Details Card (Note + Area + Payment + Schedule) */}
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[#022638]">
                  {isJastip ? 'Daftar titipan (wajib)' : 'Catatan untuk driver (opsional)'}
                </span>
                {isJastip ? (
                  <textarea
                    rows={2}
                    required
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="cth: Ayam Geprek (1), Es Teh (1)"
                    className="w-full rounded-xl border border-amber-200 bg-[#fffdf4] p-2.5 text-sm outline-none placeholder:text-slate-400 focus:border-[#0a3566] focus:bg-white"
                  />
                ) : (
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="cth: bawa helm 1, tunggu dekat gerbang"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-[#f8fafc] px-3 text-xs outline-none placeholder:text-slate-400 focus:border-[#0a3566] focus:bg-white"
                  />
                )}
              </label>

              {hasBlockedPhone && (
                <div
                  role="alert"
                  className="anim-fade flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2.5 text-[11px] font-semibold leading-relaxed text-rose-800"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{WA_IN_NOTES_ERROR}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <span className="block text-[11px] font-bold text-[#022638]">
                    {mode === 'map' ? 'Jarak rute' : 'Area tarif'}
                  </span>
                  {mode === 'manual' ? (
                    <div ref={zoneMenuRef} className="relative">
                      <button
                        type="button"
                        onClick={() => setZoneMenuOpen((v) => !v)}
                        className="flex h-10 w-full items-center justify-between gap-1.5 rounded-xl border border-slate-200 bg-[#f8fafc] px-2.5 text-xs font-bold text-[#022638] hover:border-[#0a3566]/40"
                      >
                        <span className="truncate">{zoneLabel}</span>
                        <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform ${zoneMenuOpen ? 'rotate-180' : ''}`} />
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
                                  setManualZoneSelected(true);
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
                    <div className="num flex h-10 items-center gap-1.5 rounded-xl bg-[#eef3f8] px-3 text-xs font-extrabold text-[#0a3566]">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span>{distanceKm} km</span>
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <span className="block text-[11px] font-bold text-[#022638]">Bayar pakai</span>
                  <SlidingSegmented
                    size="lg"
                    ariaLabel="Metode pembayaran"
                    value={paymentMethod}
                    onChange={(next) => {
                      if (next === paymentMethod) return;
                      setPaymentMethod(next);
                      onToast?.(
                        next === 'qris'
                          ? 'QRIS dipilih — nominal terkunci otomatis setelah driver ambil order.'
                          : 'Tunai (COD) dipilih — siapkan uang pas saat driver sampai.',
                        'info'
                      );
                    }}
                    options={[
                      { value: 'qris', label: 'QRIS', icon: QrCode },
                      { value: 'cod', label: 'Tunai', icon: Wallet }
                    ]}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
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
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-[#eef3f8]'
                  }`}
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  {scheduledEnabled ? 'Dijadwalkan' : 'Jadwalkan nanti'}
                </button>
                {scheduledEnabled && (
                  <input
                    type="datetime-local"
                    min={getMinScheduleLocal()}
                    value={scheduledAt}
                    onChange={(e) => {
                      setScheduledAt(e.target.value);
                      if (error) setError('');
                    }}
                    className="h-8 min-w-[175px] flex-1 rounded-full border border-[#0a3566]/30 bg-[#f8fafc] px-3 text-[11px] font-semibold outline-none focus:border-[#0a3566] focus:bg-white"
                  />
                )}
              </div>
            </div>

            {isGacoanOrder && (
              <div className="anim-fade space-y-2.5 rounded-2xl border border-[#f7ca14] bg-[#fffdf0] p-3.5 text-xs shadow-xs">
                <div className="flex items-start gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0a3566] text-[#f7ca14]">
                    <ShoppingBag className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 space-y-1">
                    <h4 className="font-extrabold text-[#022638]">
                      Mau beli Mie Gacoan? Lewat Open PO aja!
                    </h4>
                    <p className="text-[11px] leading-relaxed text-[#6b5000]">
                      {checkingGacoan
                        ? 'Mengecek Open PO Gacoan yang sedang buka...'
                        : activeGacoanPools.length > 0
                          ? `Ada ${activeGacoanPools.length} Open PO Gacoan aktif! Gabung sekarang supaya driver bisa sekalian borong & ongkir lebih hemat.`
                          : 'Antrean Gacoan ramai, jadi pesanan Gacoan diarahkan ke menu Open PO sampai ada driver yang membuka jastip Gacoan.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleGoGacoanOpenPo}
                  className="anim-press inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
                >
                  <span>
                    {activeGacoanPools.length > 0
                      ? 'Gabung Open PO Gacoan sekarang'
                      : 'Buka menu Open PO Gacoan'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}

            {error && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                {error}
              </p>
            )}
            {geoInfo && (
              <GeoHelpNotice
                info={geoInfo}
                compact
                onRetry={() => handleUseCurrentFor(lastGpsTarget)}
                onDismiss={() => setGeoInfo(null)}
              />
            )}
          </div>

          {/* Sticky Footer: Calm Price + Clear Action */}
          <div className="shrink-0 border-t border-slate-200/80 bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-1.5">
                  <span className="num text-xl font-extrabold leading-none text-[#0a3566]">
                    ~{fmtRp(serviceFee)}
                  </span>
                  {distanceKm > 0 && (
                    <span className="num rounded bg-[#eef3f8] px-1.5 py-0.5 text-[10px] font-bold text-[#0a3566]">
                      {distanceKm} km · ~{estimateEtaMinutes(distanceKm, serviceType, extraStops)} mnt
                    </span>
                  )}
                  {extraStops > 0 && (
                    <span className="rounded bg-[#fff6cf] px-1.5 py-0.5 text-[10px] font-bold text-[#755800]">
                      +{extraStops} tempat
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-[10px] font-medium text-slate-500">
                  {isJastip
                    ? 'Acuan jasa · belanja diisi jastiper'
                    : distanceKm > 0
                      ? 'Estimasi jarak · akhir sepakat dengan driver'
                      : `Acuan ${zoneLabel} · akhir sepakat dengan driver`}
                </p>
              </div>
              <button
                type={isGacoanOrder ? 'button' : 'submit'}
                onClick={isGacoanOrder ? handleGoGacoanOpenPo : undefined}
                disabled={busy || (!isGacoanOrder && (sameMapPoint || hasBlockedPhone))}
                className="anim-press inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-[#0a3566] px-5 text-sm font-extrabold text-[#f7ca14] shadow-lg shadow-[#0a3566]/15 hover:bg-[#022638] disabled:opacity-50"
              >
                <span>{isGacoanOrder ? 'Ke Open PO' : busy ? 'Mengirim...' : 'Lanjut'}</span>
                {!busy && <ArrowRight className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </form>

        {/* Confirmation Sheet with Clear Customer Reminder */}
        {confirmOpen && (
          <div className="anim-fade absolute inset-0 z-50 flex items-end justify-center bg-[#022638]/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
            <div className="anim-dialog w-full max-w-sm space-y-4 rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[#022638] shadow-2xl sm:rounded-3xl">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#eef3f8] px-2.5 py-0.5 text-[10px] font-extrabold text-[#0a3566]">
                    {isJastip ? <ShoppingBag className="h-3 w-3 text-[#d4a400]" /> : <Bike className="h-3 w-3" />}
                    {isJastip ? 'Konfirmasi Jastip' : 'Konfirmasi Anjem'}
                  </span>
                  <h3 className="text-base font-extrabold">Cek pesanan sebelum dikirim</h3>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmOpen(false)}
                  aria-label="Kembali"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3 rounded-2xl border border-slate-200 bg-[#f8fafc] p-3.5 text-xs">
                <div className="relative pl-6">
                  <span className="absolute bottom-2 left-[7px] top-2.5 border-l-2 border-dashed border-slate-300" aria-hidden="true" />
                  <div className="relative pb-2.5">
                    <span className="absolute -left-6 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#0a3566] text-[9px] font-extrabold text-[#f7ca14]">A</span>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      {isJastip ? 'Beli di' : 'Jemput'}
                    </span>
                    <span className="font-bold text-[#022638]">{pickupSummary}</span>
                  </div>
                  <div className="relative">
                    <span className="absolute -left-6 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#f7ca14] text-[9px] font-extrabold text-[#022638]">B</span>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">Antar ke</span>
                    <span className="font-bold text-[#022638]">{dropoffSummary}</span>
                  </div>
                </div>

                {scheduledEnabled && scheduledAt && (
                  <div className="border-t border-slate-200/80 pt-2">
                    <span className="block text-[10px] font-bold uppercase text-slate-400">Jadwal</span>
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
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      {isJastip ? 'Daftar titipan' : 'Catatan'}
                    </span>
                    <span className="text-slate-700">{note.trim()}</span>
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-slate-200/80 pt-2.5">
                  <span className="text-slate-600">
                    {paymentMethod === 'qris' ? 'QRIS Dinamis' : 'Tunai (COD)'}
                    {distanceKm > 0 ? ` · ${distanceKm} km` : ` · ${zoneLabel}`}
                  </span>
                  <strong className="num text-base font-extrabold text-[#0a3566]">~{fmtRp(serviceFee)}</strong>
                </div>
              </div>

              {/* Friendly Scannable Customer Reminder */}
              <div className="space-y-1.5 rounded-2xl border border-amber-200 bg-[#fffdf2] p-3 text-[11px] leading-relaxed text-[#6b5000]">
                <div className="font-extrabold text-[#022638]">Pengingat untuk pemesan</div>
                <div className="flex items-start gap-2">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#b78900]" />
                  <span>Harga di atas hanya <strong>acuan awal</strong> — tarif akhir/belanja bisa disesuaikan bersama driver.</span>
                </div>
                <div className="flex items-start gap-2">
                  <MessageCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>Pastikan <strong>WhatsApp aktif</strong> supaya mudah dihubungi driver saat menuju lokasi.</span>
                </div>
                <div className="flex items-start gap-2">
                  <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0a3566]" />
                  <span>Pembatalan baru dibuka setelah <strong>5 menit</strong> agar tidak merugikan driver.</span>
                </div>
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmOpen(false)}
                  className="anim-press h-11 flex-1 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Ubah dulu
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConfirmSubmit}
                  className="anim-press h-11 flex-[1.35] rounded-xl bg-[#0a3566] text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638] disabled:opacity-60"
                >
                  {busy ? 'Mengirim...' : 'Pesan sekarang'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
