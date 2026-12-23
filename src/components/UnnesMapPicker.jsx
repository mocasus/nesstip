import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { Crosshair } from 'lucide-react';
import { UNNES_CENTER, UNNES_SPOTS } from '../data/unnes';

function makePinIcon(label, kind) {
  return L.divIcon({
    className: '',
    html: `<div class="nesstip-pin ${kind}">${label}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15]
  });
}

export function UnnesMapPicker({
  pickup,
  dropoff,
  activeTarget = 'pickup', // 'pickup' | 'dropoff' | 'readonly'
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
  const lineRef = useRef(null);
  const activeTargetRef = useRef(activeTarget);
  const onPickRef = useRef(onPickPoint);

  activeTargetRef.current = activeTarget;
  onPickRef.current = onPickPoint;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined;
    const map = L.map(containerRef.current, {
      center: [UNNES_CENTER.lat, UNNES_CENTER.lng],
      zoom: 15,
      zoomControl: false,
      attributionControl: false
    });

    if (!readOnly) {
      L.control.zoom({ position: 'bottomright' }).addTo(map);
    }

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19
    }).addTo(map);

    if (!readOnly) {
      map.on('click', (e) => {
        const { lat, lng } = e.latlng;
        // Find nearest named spot if within ~180m for nicer labels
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
        onPickRef.current?.(activeTargetRef.current, { lat, lng, label, area });
      });
    }

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      pickupMarkerRef.current = null;
      dropoffMarkerRef.current = null;
      lineRef.current = null;
    };
  }, [readOnly]);

  // Sync markers & dashed route polyline whenever pickup/dropoff change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (pickup?.lat && pickup?.lng) {
      if (!pickupMarkerRef.current) {
        pickupMarkerRef.current = L.marker([pickup.lat, pickup.lng], {
          icon: makePinIcon('A', 'pickup')
        }).addTo(map);
      } else {
        pickupMarkerRef.current.setLatLng([pickup.lat, pickup.lng]);
      }
      pickupMarkerRef.current.bindTooltip(pickup.label || 'Titik A', { direction: 'top', offset: [0, -14] });
    } else if (pickupMarkerRef.current) {
      map.removeLayer(pickupMarkerRef.current);
      pickupMarkerRef.current = null;
    }

    if (dropoff?.lat && dropoff?.lng) {
      if (!dropoffMarkerRef.current) {
        dropoffMarkerRef.current = L.marker([dropoff.lat, dropoff.lng], {
          icon: makePinIcon('B', 'dropoff')
        }).addTo(map);
      } else {
        dropoffMarkerRef.current.setLatLng([dropoff.lat, dropoff.lng]);
      }
      dropoffMarkerRef.current.bindTooltip(dropoff.label || 'Titik B', { direction: 'top', offset: [0, -14] });
    } else if (dropoffMarkerRef.current) {
      map.removeLayer(dropoffMarkerRef.current);
      dropoffMarkerRef.current = null;
    }

    if (pickup?.lat && dropoff?.lat) {
      const pts = [
        [pickup.lat, pickup.lng],
        [dropoff.lat, dropoff.lng]
      ];
      if (!lineRef.current) {
        lineRef.current = L.polyline(pts, {
          color: '#0a3566',
          weight: 4,
          dashArray: '8 8',
          opacity: 0.85
        }).addTo(map);
      } else {
        lineRef.current.setLatLngs(pts);
      }
      map.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 16 });
    } else if (lineRef.current) {
      map.removeLayer(lineRef.current);
      lineRef.current = null;
      const single = pickup?.lat ? pickup : dropoff?.lat ? dropoff : null;
      if (single) map.panTo([single.lat, single.lng]);
    }
  }, [pickup?.lat, pickup?.lng, pickup?.label, dropoff?.lat, dropoff?.lng, dropoff?.label]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#0a3566]/15 bg-[#e9eff6]">
      <div ref={containerRef} style={{ height: `${height}px`, width: '100%' }} />
      {!readOnly && !hideTopOverlay && (
        <div className="pointer-events-none absolute inset-x-2.5 top-2.5 z-[400] flex items-center justify-between gap-2">
          <span className="rounded-full bg-[#022638]/90 px-3 py-1 text-[11px] font-bold text-[#f7ca14] shadow-sm backdrop-blur-sm">
            Ketuk peta untuk titik {activeTarget === 'pickup' ? 'A (Jemput)' : 'B (Tujuan)'}
          </span>
          {onUseGps && (
            <button
              type="button"
              onClick={onUseGps}
              className="pointer-events-auto anim-press inline-flex h-8 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-[#0a3566] shadow-sm"
            >
              <Crosshair className="h-3.5 w-3.5" /> GPS
            </button>
          )}
        </div>
      )}
    </div>
  );
}
