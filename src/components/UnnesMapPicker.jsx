import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Layers, Maximize2, Minus, Plus, WifiOff } from 'lucide-react';
import { calcDistanceKm, UNNES_CENTER, UNNES_SPOTS } from '../data/unnes';

const TILE_LAYERS = {
  street: {
    id: 'street',
    label: 'Jalan',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    options: {
      maxZoom: 19,
      updateWhenIdle: true,
      updateWhenZooming: false,
      keepBuffer: 2
    }
  },
  clean: {
    id: 'clean',
    label: 'Bersih',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    options: {
      maxZoom: 19,
      updateWhenIdle: true,
      updateWhenZooming: false,
      keepBuffer: 2
    }
  },
  satellite: {
    id: 'satellite',
    label: 'Satelit',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    options: {
      maxZoom: 19,
      updateWhenIdle: true,
      updateWhenZooming: false,
      keepBuffer: 2
    }
  }
};

const LAYER_ORDER = ['street', 'clean', 'satellite'];

function isValidCoord(pt) {
  if (!pt) return false;
  const lat = Number(pt.lat);
  const lng = Number(pt.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);
}

function makePinIcon(label, kind, isActive = false) {
  return L.divIcon({
    className: 'nesstip-pin-wrap',
    html: `<div class="nesstip-pin ${kind}${isActive ? ' pin-pulse' : ''}">${label}</div>`,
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
    marker.bindTooltip(text, {
      direction: 'top',
      offset: [0, -18],
      className: 'nesstip-map-tooltip',
      opacity: 0.98
    });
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
  const tileLayerRef = useRef(null);
  const pickupMarkerRef = useRef(null);
  const dropoffMarkerRef = useRef(null);
  const liveMarkerRef = useRef(null);
  const lineHaloRef = useRef(null);
  const lineRef = useRef(null);
  const activeTargetRef = useRef(activeTarget);
  const onPickRef = useRef(onPickPoint);
  const didInitialFitRef = useRef(false);
  const lastRouteKeyRef = useRef('');
  const lastDirectPickAtRef = useRef(0);
  const lastPanEndAtRef = useRef(0);
  const isDraggingMarkerRef = useRef(false);
  const lastActivePinRef = useRef('');

  const [mapStyle, setMapStyle] = useState('street');
  const [tilesOffline, setTilesOffline] = useState(false);

  activeTargetRef.current = activeTarget;
  onPickRef.current = onPickPoint;

  const hasP = isValidCoord(pickup);
  const hasD = isValidCoord(dropoff);
  const hasLive = isValidCoord(liveCustomerPoint);

  const distanceKm = useMemo(() => {
    if (!hasP || !hasD) return 0;
    return calcDistanceKm(
      { lat: Number(pickup.lat), lng: Number(pickup.lng) },
      { lat: Number(dropoff.lat), lng: Number(dropoff.lng) }
    );
  }, [hasP, hasD, pickup?.lat, pickup?.lng, dropoff?.lat, dropoff?.lng]);

  const fitRoute = (animated = true) => {
    const map = mapRef.current;
    if (!map) return;
    const pts = [];
    if (isValidCoord(pickup)) pts.push([Number(pickup.lat), Number(pickup.lng)]);
    if (isValidCoord(dropoff)) pts.push([Number(dropoff.lat), Number(dropoff.lng)]);
    if (isValidCoord(liveCustomerPoint)) {
      pts.push([Number(liveCustomerPoint.lat), Number(liveCustomerPoint.lng)]);
    }
    if (pts.length >= 2) {
      map.fitBounds(L.latLngBounds(pts), {
        paddingTopLeft: [44, 52],
        paddingBottomRight: readOnly ? [44, 42] : [60, 48],
        maxZoom: 16,
        animate: animated,
        duration: 0.3
      });
    } else if (pts.length === 1) {
      map.setView(pts[0], 15, { animate: animated });
    } else {
      map.setView([UNNES_CENTER.lat, UNNES_CENTER.lng], 15, { animate: animated });
    }
  };

  const handleZoom = (delta) => {
    const map = mapRef.current;
    if (!map) return;
    const minZ = typeof map.getMinZoom === 'function' ? map.getMinZoom() : 4;
    const maxZ = typeof map.getMaxZoom === 'function' ? map.getMaxZoom() : 19;
    const current = Math.round(map.getZoom());
    const next = Math.max(minZ, Math.min(maxZ, current + delta));
    map.setZoom(next, { animate: true });
  };

  const cycleMapStyle = () => {
    setTilesOffline(false);
    setMapStyle((cur) => {
      const idx = LAYER_ORDER.indexOf(cur);
      return LAYER_ORDER[(idx + 1) % LAYER_ORDER.length];
    });
  };

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return undefined;

    const map = L.map(el, {
      center: [UNNES_CENTER.lat, UNNES_CENTER.lng],
      zoom: 15,
      minZoom: 4,
      maxZoom: 19,
      preferCanvas: true,
      zoomControl: false,
      attributionControl: false,
      doubleClickZoom: false,
      dragging: true,
      touchZoom: true,
      scrollWheelZoom: !readOnly,
      inertia: true,
      inertiaDeceleration: 3000,
      inertiaMaxSpeed: 1500,
      bounceAtZoomLimits: false,
      zoomAnimation: true,
      fadeAnimation: false,
      markerZoomAnimation: true
    });

    if (!readOnly) {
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
    const t1 = setTimeout(() => map.invalidateSize({ animate: false }), 160);
    const t2 = setTimeout(() => map.invalidateSize({ animate: false }), 420);

    let observer;
    let resizeTimer;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        if (isDraggingMarkerRef.current) return;
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          if (mapRef.current && !isDraggingMarkerRef.current) {
            mapRef.current.invalidateSize({ animate: false, pan: false });
          }
        }, 120);
      });
      observer.observe(el);
    }

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(resizeTimer);
      observer?.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      pickupMarkerRef.current = null;
      dropoffMarkerRef.current = null;
      liveMarkerRef.current = null;
      lineHaloRef.current = null;
      lineRef.current = null;
      didInitialFitRef.current = false;
      lastRouteKeyRef.current = '';
    };
  }, [readOnly]);

  // Swap tile layer cleanly with automatic fallback (CARTO -> OSM) and offline detection
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return undefined;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    const cfg = TILE_LAYERS[mapStyle] || TILE_LAYERS.street;
    const layer = L.tileLayer(cfg.url, cfg.options).addTo(map);
    tileLayerRef.current = layer;

    let errorCount = 0;
    let loadCount = 0;
    let fallbackLayer = null;

    layer.on('tileload', () => {
      loadCount += 1;
      setTilesOffline(false);
    });

    layer.on('tileerror', () => {
      errorCount += 1;
      if (mapStyle === 'street' && !fallbackLayer && errorCount >= 2 && mapRef.current) {
        const esri = TILE_LAYERS.clean;
        fallbackLayer = L.tileLayer(esri.url, esri.options).addTo(map);
        tileLayerRef.current = fallbackLayer;
        let fbErrs = 0;
        fallbackLayer.on('tileload', () => setTilesOffline(false));
        fallbackLayer.on('tileerror', () => {
          fbErrs += 1;
          if (fbErrs >= 3 && loadCount === 0) setTilesOffline(true);
        });
        layer.remove();
      } else if (errorCount >= 3 && loadCount === 0) {
        setTilesOffline(true);
      }
    });

    return () => {
      if (fallbackLayer && map.hasLayer(fallbackLayer)) map.removeLayer(fallbackLayer);
      if (map.hasLayer(layer)) map.removeLayer(layer);
    };
  }, [mapStyle]);

  // Sync markers, 2-layer route line, live dot & bounds smoothly without hijacking pan/zoom
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const pLat = hasP ? Number(pickup.lat) : 0;
    const pLng = hasP ? Number(pickup.lng) : 0;
    const dLat = hasD ? Number(dropoff.lat) : 0;
    const dLng = hasD ? Number(dropoff.lng) : 0;
    const lLat = hasLive ? Number(liveCustomerPoint.lat) : 0;
    const lLng = hasLive ? Number(liveCustomerPoint.lng) : 0;
    const isSat = mapStyle === 'satellite';

    const activePinKey = `${readOnly ? 'ro' : activeTarget}`;
    const shouldUpdateIcon = activePinKey !== lastActivePinRef.current;
    if (shouldUpdateIcon) lastActivePinRef.current = activePinKey;

    if (hasP) {
      const isActiveA = !readOnly && activeTarget === 'pickup';
      if (!pickupMarkerRef.current) {
        const marker = L.marker([pLat, pLng], {
          icon: makePinIcon('A', 'pickup', isActiveA),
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
      } else {
        if (shouldUpdateIcon) pickupMarkerRef.current.setIcon(makePinIcon('A', 'pickup', isActiveA));
        if (!isDraggingMarkerRef.current) {
          pickupMarkerRef.current.setLatLng([pLat, pLng]);
        }
      }
      updateMarkerTooltip(pickupMarkerRef.current, pickup.label || 'Titik A');
    } else if (pickupMarkerRef.current) {
      map.removeLayer(pickupMarkerRef.current);
      pickupMarkerRef.current = null;
    }

    if (hasD) {
      const isActiveB = !readOnly && activeTarget === 'dropoff';
      if (!dropoffMarkerRef.current) {
        const marker = L.marker([dLat, dLng], {
          icon: makePinIcon('B', 'dropoff', isActiveB),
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
      } else {
        if (shouldUpdateIcon) dropoffMarkerRef.current.setIcon(makePinIcon('B', 'dropoff', isActiveB));
        if (!isDraggingMarkerRef.current) {
          dropoffMarkerRef.current.setLatLng([dLat, dLng]);
        }
      }
      updateMarkerTooltip(dropoffMarkerRef.current, dropoff.label || 'Titik B');
    } else if (dropoffMarkerRef.current) {
      map.removeLayer(dropoffMarkerRef.current);
      dropoffMarkerRef.current = null;
    }

    // 2-layer crisp route line (soft halo + rounded dashed stroke)
    if (hasP && hasD) {
      const routePts = [
        [pLat, pLng],
        [dLat, dLng]
      ];
      const haloColor = isSat ? 'rgba(2, 38, 56, 0.72)' : 'rgba(255, 255, 255, 0.85)';
      const strokeColor = isSat ? '#f7ca14' : '#0a3566';

      if (!lineHaloRef.current) {
        lineHaloRef.current = L.polyline(routePts, {
          color: haloColor,
          weight: 7,
          lineCap: 'round',
          lineJoin: 'round',
          opacity: 0.9,
          interactive: false
        }).addTo(map);
      } else {
        lineHaloRef.current.setLatLngs(routePts);
        lineHaloRef.current.setStyle({ color: haloColor });
      }

      if (!lineRef.current) {
        lineRef.current = L.polyline(routePts, {
          color: strokeColor,
          weight: 3.5,
          dashArray: '7 9',
          lineCap: 'round',
          lineJoin: 'round',
          opacity: 0.95,
          interactive: false
        }).addTo(map);
      } else {
        lineRef.current.setLatLngs(routePts);
        lineRef.current.setStyle({ color: strokeColor });
      }
    } else {
      if (lineHaloRef.current) {
        map.removeLayer(lineHaloRef.current);
        lineHaloRef.current = null;
      }
      if (lineRef.current) {
        map.removeLayer(lineRef.current);
        lineRef.current = null;
      }
    }

    // Live pulsing GPS dot of customer for assigned driver
    if (hasLive) {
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
    } else if (liveMarkerRef.current) {
      map.removeLayer(liveMarkerRef.current);
      liveMarkerRef.current = null;
    }

    // Include A, B, and live GPS point when computing initial/changed route bounds
    const fitPts = [];
    if (hasP) fitPts.push([pLat, pLng]);
    if (hasD) fitPts.push([dLat, dLng]);
    if (hasLive) fitPts.push([lLat, lLng]);

    const routeKey = [
      hasP ? `${pLat.toFixed(5)},${pLng.toFixed(5)}` : '',
      hasD ? `${dLat.toFixed(5)},${dLng.toFixed(5)}` : '',
      hasLive ? `${lLat.toFixed(4)},${lLng.toFixed(4)}` : ''
    ].join('|');

    if (fitPts.length >= 2) {
      const bounds = L.latLngBounds(fitPts);
      const routeChanged = routeKey !== lastRouteKeyRef.current;
      const userJustInteracted = Date.now() - lastDirectPickAtRef.current < 450;

      if (!didInitialFitRef.current) {
        didInitialFitRef.current = true;
        lastRouteKeyRef.current = routeKey;
        map.fitBounds(bounds, {
          paddingTopLeft: [44, 52],
          paddingBottomRight: readOnly ? [44, 42] : [60, 48],
          maxZoom: 16,
          animate: false
        });
      } else if (routeChanged) {
        lastRouteKeyRef.current = routeKey;
        if (!userJustInteracted && !map.getBounds().pad(-0.12).contains(bounds)) {
          map.fitBounds(bounds, {
            paddingTopLeft: [44, 52],
            paddingBottomRight: readOnly ? [44, 42] : [60, 48],
            maxZoom: 16,
            animate: true,
            duration: 0.3
          });
        }
      }
    } else if (fitPts.length === 1 && !didInitialFitRef.current) {
      didInitialFitRef.current = true;
      lastRouteKeyRef.current = routeKey;
      map.setView(fitPts[0], hasLive ? 16 : 15, { animate: false });
    }
  }, [
    hasP,
    hasD,
    hasLive,
    pickup?.lat,
    pickup?.lng,
    pickup?.label,
    dropoff?.lat,
    dropoff?.lng,
    dropoff?.label,
    liveCustomerPoint?.lat,
    liveCustomerPoint?.lng,
    liveCustomerPoint?.label,
    activeTarget,
    mapStyle,
    readOnly
  ]);

  const currentLayer = TILE_LAYERS[mapStyle] || TILE_LAYERS.street;

  return (
    <div className="relative isolate z-0 overflow-hidden rounded-2xl border border-[#0a3566]/15 bg-[#e9eff6]">
      <div
        ref={containerRef}
        style={{ height: `${height}px`, width: '100%', touchAction: 'none' }}
      />

      {/* Offline / slow tile notice (only shown when tiles actually fail) */}
      {tilesOffline && (
        <div className="pointer-events-none absolute inset-x-0 bottom-12 z-[390] flex justify-center px-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#022638]/90 px-3 py-1 text-[10px] font-bold text-white shadow-sm">
            <WifiOff className="h-3 w-3 text-[#f7ca14]" />
            Peta lambat — pin &amp; jarak tetap aktif
          </span>
        </div>
      )}

      {/* Top Overlay: readOnly legend OR interactive instruction pill */}
      {readOnly && (hasP || hasD || hasLive) && (
        <div className="pointer-events-none absolute inset-x-2.5 top-2.5 z-[400] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 rounded-full bg-[#022638]/90 px-2.5 py-1 text-[10px] font-bold text-white shadow-sm">
            {hasP && (
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-2 w-2 rounded-full bg-[#0a3566] ring-1 ring-[#f7ca14]" /> A
              </span>
            )}
            {hasD && (
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-2 w-2 rounded-full bg-[#f7ca14]" /> B
              </span>
            )}
            {hasLive && (
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" /> Live
              </span>
            )}
          </div>
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={cycleMapStyle}
              title={`Ganti tampilan peta (${currentLayer.label})`}
              aria-label={`Ganti tampilan peta, saat ini ${currentLayer.label}`}
              className="anim-press inline-flex h-8 items-center gap-1 rounded-xl border border-slate-200/90 bg-white/95 px-2 text-[10px] font-extrabold text-[#0a3566] shadow-sm hover:bg-white"
            >
              <Layers className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{currentLayer.label}</span>
            </button>
            <button
              type="button"
              onClick={() => fitRoute(true)}
              title="Pusatkan seluruh rute"
              aria-label="Pusatkan seluruh rute"
              className="anim-press inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/90 bg-white/95 text-[#0a3566] shadow-sm hover:bg-white"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {!readOnly && (
        <div className="pointer-events-none absolute inset-x-2.5 top-2.5 z-[400] flex items-center justify-between gap-2">
          {!hideTopOverlay ? (
            <span className="rounded-full bg-[#022638]/92 px-3 py-1 text-[11px] font-bold text-[#f7ca14] shadow-sm">
              Ketuk / geser pin {activeTarget === 'pickup' ? 'A (Jemput)' : 'B (Tujuan)'}
            </span>
          ) : (
            <span />
          )}
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={cycleMapStyle}
              title={`Ganti tampilan peta (${currentLayer.label})`}
              aria-label={`Ganti tampilan peta, saat ini ${currentLayer.label}`}
              className="anim-press inline-flex h-8 items-center gap-1 rounded-xl border border-slate-200/90 bg-white/95 px-2.5 text-[10px] font-extrabold text-[#0a3566] shadow-sm hover:bg-white"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>{currentLayer.label}</span>
            </button>
            {onUseGps && (
              <button
                type="button"
                onClick={onUseGps}
                aria-label="Gunakan lokasi GPS"
                className="anim-press inline-flex h-8 items-center gap-1 rounded-xl border border-slate-200/90 bg-white/95 px-2.5 text-[11px] font-bold text-[#0a3566] shadow-sm hover:bg-white"
              >
                <Crosshair className="h-3.5 w-3.5" /> GPS
              </button>
            )}
          </div>
        </div>
      )}

      {/* Bottom-left Distance Chip */}
      {distanceKm > 0 && (
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-[400]">
          <span className="num inline-flex items-center gap-1 rounded-full border border-white/25 bg-[#022638]/90 px-2.5 py-1 text-[10px] font-extrabold text-white shadow-sm">
            {distanceKm >= 100 ? Math.round(distanceKm) : distanceKm.toFixed(1)} km
          </span>
        </div>
      )}

      {/* Bottom-right Custom React Zoom & Recenter Controls */}
      {!readOnly && (
        <div className="pointer-events-auto absolute bottom-2.5 right-2.5 z-[400] flex flex-col gap-1">
          <button
            type="button"
            onClick={() => handleZoom(1)}
            aria-label="Perbesar peta"
            title="Perbesar peta"
            className="anim-press flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/90 bg-white/95 text-[#0a3566] shadow-sm hover:bg-white"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => handleZoom(-1)}
            aria-label="Perkecil peta"
            title="Perkecil peta"
            className="anim-press flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/90 bg-white/95 text-[#0a3566] shadow-sm hover:bg-white"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => fitRoute(true)}
            aria-label="Pusatkan seluruh rute"
            title="Pusatkan seluruh rute"
            className="anim-press mt-0.5 flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/90 bg-white/95 text-[#0a3566] shadow-sm hover:bg-white"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
