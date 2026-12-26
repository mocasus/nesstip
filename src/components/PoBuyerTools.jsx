import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import {
  Crosshair,
  ExternalLink,
  MapPin,
  Minus,
  Plus,
  X,
  ZoomIn
} from 'lucide-react';
import { formatWaLocal } from '../data/unnes';

export function parseCoordsFromText(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  const match = text.match(/(-?\d{1,2}\.\d{4,})\s*,\s*(-?\d{1,3}\.\d{4,})/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  const cleanedLabel = text
    .replace(/\(\s*-?\d{1,2}\.\d{4,}\s*,\s*-?\d{1,3}\.\d{4,}\s*\)/g, '')
    .trim();
  return {
    lat,
    lng,
    label: cleanedLabel || `${lat.toFixed(5)}, ${lng.toFixed(5)}`
  };
}

export function formatPhonePretty(raw) {
  const local = formatWaLocal(raw);
  if (!local) return '';
  if (local.length >= 11) {
    return `${local.slice(0, 4)}-${local.slice(4, 8)}-${local.slice(8)}`;
  }
  return local;
}

export function ReceiptZoomModal({ url, title = 'Foto Struk', onClose }) {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    setScale(1);
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose?.();
      } else if (e.key === '+' || e.key === '=') {
        setScale((s) => Math.min(3.5, Math.round((s + 0.5) * 10) / 10));
      } else if (e.key === '-') {
        setScale((s) => Math.max(1, Math.round((s - 0.5) * 10) / 10));
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [url, onClose]);

  if (!url || typeof document === 'undefined') return null;

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      className="anim-fade fixed inset-0 z-[140] flex flex-col bg-[#022638]/92 text-white backdrop-blur-xs"
    >
      {/* Top Toolbar */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <ZoomIn className="h-4 w-4 shrink-0 text-[#f7ca14]" />
          <h4 className="truncate text-sm font-extrabold">{title}</h4>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <div className="inline-flex items-center rounded-xl border border-white/15 bg-white/10 p-0.5">
            <button
              type="button"
              onClick={() => setScale((s) => Math.max(1, Math.round((s - 0.5) * 10) / 10))}
              disabled={scale <= 1}
              aria-label="Perkecil"
              className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-white/15 disabled:opacity-40"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setScale(1)}
              className="num min-w-[44px] px-1 text-[11px] font-bold hover:text-[#f7ca14]"
              title="Reset zoom"
            >
              {Math.round(scale * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(3.5, Math.round((s + 0.5) * 10) / 10))}
              disabled={scale >= 3.5}
              aria-label="Perbesar"
              className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-white/15 disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="hidden h-8 items-center gap-1 rounded-xl border border-white/20 bg-white/10 px-2.5 text-[11px] font-bold hover:bg-white/20 sm:inline-flex"
          >
            Buka asli <ExternalLink className="h-3 w-3" />
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau struk"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/20 bg-white/10 hover:bg-white/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Zoom Area */}
      <div className="flex flex-1 items-center justify-center overflow-auto p-4">
        <img
          src={url}
          alt={title}
          onDoubleClick={() => setScale((s) => (s > 1 ? 1 : 2))}
          style={{
            width: `${scale * 100}%`,
            maxWidth: scale === 1 ? '680px' : 'none',
            maxHeight: scale === 1 ? '78vh' : 'none'
          }}
          className="cursor-zoom-in rounded-2xl bg-white object-contain shadow-2xl transition-[width] duration-200 ease-out"
        />
      </div>

      <div className="border-t border-white/10 px-4 py-2 text-center text-[11px] text-white/75">
        Ketuk 2× gambar atau gunakan tombol + / - untuk memperbesar &amp; geser struk.
      </div>
    </div>,
    document.body
  );
}

export function PoMapZoomModal({ lat, lng, label, buyerName, onClose }) {
  const mapElRef = useRef(null);
  const mapRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  useEffect(() => {
    if (!mapElRef.current || !Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
    const map = L.map(mapElRef.current, {
      center: [lat, lng],
      zoom: 17,
      zoomControl: false,
      attributionControl: false
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19
    }).addTo(map);
    const pinIcon = L.divIcon({
      className: '',
      html: '<div style="width:28px;height:28px;border-radius:999px;background:#0a3566;border:3px solid #f7ca14;box-shadow:0 4px 12px rgba(2,38,56,0.35);display:flex;align-items:center;justify-content:center;color:#f7ca14;font-weight:800;font-size:12px;">B</div>',
      iconSize: [28, 28],
      iconAnchor: [14, 14]
    });
    L.marker([lat, lng], { icon: pinIcon }).addTo(map);
    mapRef.current = map;
    const t = setTimeout(() => map.invalidateSize(), 120);
    return () => {
      clearTimeout(t);
      map.remove();
      mapRef.current = null;
    };
  }, [lat, lng]);

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || typeof document === 'undefined') return null;
  const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      className="anim-fade fixed inset-0 z-[140] flex items-end justify-center bg-[#022638]/75 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div className="anim-dialog flex w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white text-[#022638] shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
          <div className="min-w-0">
            <h4 className="flex items-center gap-1.5 text-sm font-extrabold">
              <MapPin className="h-4 w-4 shrink-0 text-[#0a3566]" />
              <span className="truncate">Titik Antar · {buyerName}</span>
            </h4>
            <p className="truncate text-[11px] text-slate-500">{label}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup peta"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative h-[340px] w-full bg-slate-100 sm:h-[380px]">
          <div ref={mapElRef} className="h-full w-full" />
          <div className="absolute right-3 top-3 z-[400] flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => mapRef.current?.zoomIn()}
              aria-label="Perbesar peta"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0a3566] shadow-md hover:bg-slate-50"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.zoomOut()}
              aria-label="Perkecil peta"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0a3566] shadow-md hover:bg-slate-50"
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.setView([lat, lng], 17)}
              aria-label="Pusatkan ke pin pemesan"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0a3566] shadow-md hover:bg-slate-50"
            >
              <Crosshair className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
          <span className="num text-[11px] font-semibold text-slate-500">
            GPS: {lat.toFixed(5)}, {lng.toFixed(5)}
          </span>
          <a
            href={gmapsUrl}
            target="_blank"
            rel="noreferrer"
            className="anim-press inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0a3566] px-4 text-xs font-extrabold text-[#f7ca14] hover:bg-[#022638]"
          >
            <span>Navigasi Google Maps</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>,
    document.body
  );
}
