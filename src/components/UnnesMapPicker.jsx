import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { Crosshair, Maximize2 } from 'lucide-react';
import { UNNES_CENTER, UNNES_SPOTS } from '../data/unnes';

function makePinIcon(label, kind) {
  return L.divIcon({
    className: 'nesstip-pin-wrap',
    html: `<div class="nesstip-pin ${kind}">${label}</div>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22]
  });
}

function resolveSpotLabel(lat, lng) {
  let label = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  let area = 'Area UNNES';
  for (const spot of UNNES_SPOTS) {
    const d = Math.hypot(spot.lat - lat, spot.lng - lng);
    if (d < 0.0018) {
      label = spot.label;
      area = spot.area;
      break;
    }
  }
  return { lat, lng, label, area };
}

function updateMarkerTooltip(marker, text) {
  const existing = marker.getTooltip();
  if (!existing) {
    marker.bindTooltip(text, { direction: 'top', offset: [0, -16] });
  } else if (existing.getContent() !== text) {
    marker.setTooltipContent(text);
  }
}

export function UnnesMapPicker({
  pickup,
  dropoff,
  liveCustomerPoint = null,
  activeTarget = 'pickup',
  onPickPoint,
  onUseGps,
  height = 240,
  readOnly = false,
  hideTopOverlay = false
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const pickupMarkerRef = useRef(null);
  const dropoffMarkerRef = useRef(null);
  const liveMarkerRef = useRef(null);
  const lineRef = useRef(null);
  const activeTargetRef = useRef(activeTarget);
  const onPickRef = useRef(onPickPoint);
  const didInitialFitRef = useRef(false);
  const lastRouteKeyRef = useRef('');
  const lastDirectPickAtRef = useRef(0);
  const lastPanEndAtRef = useRef(0);
  const isDraggingMarkerRef = useRef(false);

  activeTargetRef.current = activeTarget;
  onPickRef.current = onPickPoint;

  const fitRoute = (animated = true) => {
    const map = mapRef.current;
    if (!map) return;
    const pLat = Number(pickup?.lat);
    const pLng = Number(pickup?.lng);
    const dLat = Number(dropoff?.lat);
    const dLng = Number(dropoff?.lng);
    const lLat = Number(liveCustomerPoint?.lat);
    const lLng = Number(liveCustomerPoint?.lng);
    const pts = [];
    if (Number.isFinite(pLat) && Number.isFinite(pLng) && pLat !== 0) pts.push([pLat, pLng]);
    if (Number.isFinite(dLat) && Number.isFinite(dLng) && dLat !== 0) pts.push([dLat, dLng]);
    if (Number.isFinite(lLat) && Number.isFinite(lLng) && lLat !== 0) pts.push([lLat, lLng]);
    if (pts.length >= 2) {
      map.fitBounds(L.latLngBounds(pts), {
        padding: [42, 42],
        maxZoom: 16,
        animate: animated,
        duration: 0.3
      });
    } else if (pts.length === 1) {
      map.setView(pts[0], 15, { animate: animated });
    }
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return undefined;

    const map = L.map(el, {
      center: [UNNES_CENTER.lat, UNNES_CENTER.lng],
      zoom: 15,
      zoomControl: false,
      attributionControl: false,
      doubleClickZoom: false,
      dragging: true,
      touchZoom: true,
      scrollWheelZoom: !readOnly,
      inertia: true,
      inertiaDeceleration: 2600,
      inertiaMaxSpeed: 1800,
      bounceAtZoomLimits: false,
      zoomAnimation: true,
      fadeAnimation: true,
      markerZoomAnimation: true
    });

    const primaryTiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19
    }).addTo(map);

    // Automatic fallback to CARTO Voyager if OSM tiles fail/throttle on user's network
    let tileErrorCount = 0;
    let fallbackAdded = false;
    primaryTiles.on('tileerror', () => {
      tileErrorCount += 1;
      if (!fallbackAdded && tileErrorCount >= 2 && mapRef.current) {
        fallbackAdded = true;
        L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
          maxZoom: 19,
          subdomains: 'abcd'
        }).addTo(map);
        primaryTiles.remove();
      }
    });

    if (!readOnly) {
      L.control.zoom({ position: 'bottomright' }).addTo(map);
      map.on('dragend', () => {
        lastPanEndAtRef.current = Date.now();
      });
      map.on('click', (e) => {
        if (isDraggingMarkerRef.current) return;
        const now = Date.now();
        if (now - lastPanEndAtRef.current < 160) return;
        if (now - lastDirectPickAtRef.current < 200) return;
        lastDirectPickAtRef.current = now;
        const { lat, lng } = e.latlng;
        onPickRef.current?.(activeTargetRef.current, resolveSpotLabel(lat, lng));
      });
    }

    mapRef.current = map;

    const rafId = requestAnimationFrame(() => {
      map.invalidateSize({ animate: false });
    });
    const invalidateTimer = setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 300);

    let observer;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        if (!isDraggingMarkerRef.current) {
          map.invalidateSize({ animate: false, pan: false });
        }
      });
      observer.observe(el);
    }

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(invalidateTimer);
      observer?.disconnect();
      map.remove();
      mapRef.current = null;
      pickupMarkerRef.current = null;
      dropoffMarkerRef.current = null;
      liveMarkerRef.current = null;
      lineRef.current = null;
      didInitialFitRef.current = false;
      lastRouteKeyRef.current = '';
    };
  }, [readOnly]);

  // Sync markers & dashed route line smoothly without hijacking user pan/zoom
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const pLat = Number(pickup?.lat);
    const pLng = Number(pickup?.lng);
    const dLat = Number(dropoff?.lat);
    const dLng = Number(dropoff?.lng);
    const hasP = Number.isFinite(pLat) && Number.isFinite(pLng) && pLat !== 0;
    const hasD = Number.isFinite(dLat) && Number.isFinite(dLng) && dLat !== 0;

    if (hasP) {
      if (!pickupMarkerRef.current) {
        const marker = L.marker([pLat, pLng], {
          icon: makePinIcon('A', 'pickup'),
          draggable: !readOnly,
          autoPan: !readOnly,
          autoPanPadding: [36, 36],
          autoPanSpeed: 10
        }).addTo(map);
        if (!readOnly) {
          marker.on('dragstart', () => {
            isDraggingMarkerRef.current = true;
            map.dragging.disable();
          });
          marker.on('dragend', () => {
            const pos = marker.getLatLng();
            lastDirectPickAtRef.current = Date.now();
            lastRouteKeyRef.current = `${pos.lat.toFixed(5)},${pos.lng.toFixed(5)}|${hasD ? `${dLat.toFixed(5)},${dLng.toFixed(5)}` : ''}`;
            onPickRef.current?.('pickup', resolveSpotLabel(pos.lat, pos.lng));
            map.dragging.enable();
            setTimeout(() => {
              isDraggingMarkerRef.current = false;
            }, 140);
          });
        }
        pickupMarkerRef.current = marker;
      } else if (!isDraggingMarkerRef.current) {
        pickupMarkerRef.current.setLatLng([pLat, pLng]);
      }
      updateMarkerTooltip(pickupMarkerRef.current, pickup.label || 'Titik A');
    } else if (pickupMarkerRef.current) {
      map.removeLayer(pickupMarkerRef.current);
      pickupMarkerRef.current = null;
    }

    if (hasD) {
      if (!dropoffMarkerRef.current) {
        const marker = L.marker([dLat, dLng], {
          icon: makePinIcon('B', 'dropoff'),
          draggable: !readOnly,
          autoPan: !readOnly,
          autoPanPadding: [36, 36],
          autoPanSpeed: 10
        }).addTo(map);
        if (!readOnly) {
          marker.on('dragstart', () => {
            isDraggingMarkerRef.current = true;
            map.dragging.disable();
          });
          marker.on('dragend', () => {
            const pos = marker.getLatLng();
            lastDirectPickAtRef.current = Date.now();
            lastRouteKeyRef.current = `${hasP ? `${pLat.toFixed(5)},${pLng.toFixed(5)}` : ''}|${pos.lat.toFixed(5)},${pos.lng.toFixed(5)}`;
            onPickRef.current?.('dropoff', resolveSpotLabel(pos.lat, pos.lng));
            map.dragging.enable();
            setTimeout(() => {
              isDraggingMarkerRef.current = false;
            }, 140);
          });
        }
        dropoffMarkerRef.current = marker;
      } else if (!isDraggingMarkerRef.current) {
        dropoffMarkerRef.current.setLatLng([dLat, dLng]);
      }
      updateMarkerTooltip(dropoffMarkerRef.current, dropoff.label || 'Titik B');
    } else if (dropoffMarkerRef.current) {
      map.removeLayer(dropoffMarkerRef.current);
      dropoffMarkerRef.current = null;
    }

    if (hasP && hasD) {
      const pts = [
        [pLat, pLng],
        [dLat, dLng]
      ];
      if (!lineRef.current) {
        lineRef.current = L.polyline(pts, {
          color: '#0a3566',
          weight: 4,
          dashArray: '8 8',
          opacity: 0.85,
          interactive: false
        }).addTo(map);
      } else {
        lineRef.current.setLatLngs(pts);
      }

      const routeKey = `${pLat.toFixed(5)},${pLng.toFixed(5)}|${dLat.toFixed(5)},${dLng.toFixed(5)}`;
      const routeChanged = routeKey !== lastRouteKeyRef.current;
      const userJustInteracted = Date.now() - lastDirectPickAtRef.current < 450;
      const bounds = L.latLngBounds(pts);

      if (!didInitialFitRef.current) {
        didInitialFitRef.current = true;
        lastRouteKeyRef.current = routeKey;
        map.fitBounds(bounds, { padding: [42, 42], maxZoom: 16, animate: false });
      } else if (routeChanged) {
        lastRouteKeyRef.current = routeKey;
        if (!userJustInteracted && !map.getBounds().pad(-0.12).contains(bounds)) {
          map.fitBounds(bounds, { padding: [42, 42], maxZoom: 16, animate: true, duration: 0.3 });
        }
      }
    } else if (lineRef.current) {
      map.removeLayer(lineRef.current);
      lineRef.current = null;
    }

    // Optional live pulsing GPS dot of customer for assigned driver
    const lLat = Number(liveCustomerPoint?.lat);
    const lLng = Number(liveCustomerPoint?.lng);
    if (Number.isFinite(lLat) && Number.isFinite(lLng) && lLat !== 0) {
      if (!liveMarkerRef.current) {
        liveMarkerRef.current = L.marker([lLat, lLng], {
          icon: L.divIcon({
            className: '',
            html: '<div class="relative flex h-5 w-5 items-center justify-center"><span class="absolute inline-flex h-5 w-5 animate-ping rounded-full bg-emerald-400 opacity-75"></span><span class="relative inline-flex h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-600 shadow"></span></div>',
            iconSize: [20, 20],
            iconAnchor: [10, 10]
          }),
          zIndexOffset: 900
        }).addTo(map);
      } else {
        liveMarkerRef.current.setLatLng([lLat, lLng]);
      }
      updateMarkerTooltip(liveMarkerRef.current, liveCustomerPoint.label || 'Lokasi live pemesan');
      if (!hasP && !hasD) {
        map.setView([lLat, lLng], 16, { animate: true });
      }
    } else if (liveMarkerRef.current) {
      map.removeLayer(liveMarkerRef.current);
      liveMarkerRef.current = null;
    }
  }, [
    pickup?.lat,
    pickup?.lng,
    pickup?.label,
    dropoff?.lat,
    dropoff?.lng,
    dropoff?.label,
    liveCustomerPoint?.lat,
    liveCustomerPoint?.lng,
    liveCustomerPoint?.label,
    readOnly
  ]);

  return (
    <div className="relative isolate z-0 overflow-hidden rounded-2xl border border-[#0a3566]/15 bg-[#e9eff6]">
      <div
        ref={containerRef}
        style={{ height: `${height}px`, width: '100%', touchAction: 'none' }}
      />
      {readOnly && (Number(pickup?.lat) !== 0 || Number(dropoff?.lat) !== 0 || Number(liveCustomerPoint?.lat) !== 0) && (
        <div className="pointer-events-none absolute inset-x-2.5 top-2.5 z-[400] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 rounded-full bg-[#022638]/85 px-2.5 py-1 text-[10px] font-bold text-white shadow-sm backdrop-blur-sm">
            {Number(pickup?.lat) !== 0 && (
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-2 w-2 rounded-full bg-[#0a3566] ring-1 ring-[#f7ca14]" /> A
              </span>
            )}
            {Number(dropoff?.lat) !== 0 && (
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-2 w-2 rounded-full bg-[#f7ca14]" /> B
              </span>
            )}
            {Number(liveCustomerPoint?.lat) !== 0 && (
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" /> Live
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => fitRoute(true)}
            title="Pusatkan seluruh rute"
            aria-label="Pusatkan seluruh rute"
            className="pointer-events-auto anim-press inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200/90 bg-white/95 text-[#0a3566] shadow-sm"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {!readOnly && !hideTopOverlay && (
        <div className="pointer-events-none absolute inset-x-2.5 top-2.5 z-[400] flex items-center justify-between gap-2">
          <span className="rounded-full bg-[#022638]/90 px-3 py-1 text-[11px] font-bold text-[#f7ca14] shadow-sm backdrop-blur-sm">
            Ketuk / geser pin {activeTarget === 'pickup' ? 'A (Jemput)' : 'B (Tujuan)'}
          </span>
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => fitRoute(true)}
              title="Lihat seluruh rute"
              className="anim-press inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-[#0a3566] shadow-sm"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            {onUseGps && (
              <button
                type="button"
                onClick={onUseGps}
                className="anim-press inline-flex h-8 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-[#0a3566] shadow-sm"
              >
                <Crosshair className="h-3.5 w-3.5" /> GPS
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
