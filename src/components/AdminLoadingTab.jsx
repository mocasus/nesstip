import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Play, RotateCcw, Save, Sparkles } from 'lucide-react';
import {
  DEFAULT_LOADING_SETTINGS,
  LOADING_DURATION_PRESETS,
  LOADING_SPEED_PRESETS,
  LOADING_THEMES,
  normalizeLoadingSettings
} from '../data/loadingThemes';
import { saveLoadingSettings } from '../lib/nesstipApi';
import { LoadingScreen, LdrsLoader } from './LoadingScreen';

export function AdminLoadingTab({
  loadingSettings = DEFAULT_LOADING_SETTINGS,
  onLoadingSettingsChange,
  onToast
}) {
  const [draft, setDraft] = useState(() => normalizeLoadingSettings(loadingSettings));
  const [saving, setSaving] = useState(false);
  const [previewFull, setPreviewFull] = useState(false);

  useEffect(() => {
    setDraft(normalizeLoadingSettings(loadingSettings));
  }, [loadingSettings]);

  useEffect(() => {
    if (!previewFull) return undefined;
    const dur = Math.max(300, Math.min(5000, Number(draft.duration_ms) || 1600));
    const t = setTimeout(() => setPreviewFull(false), dur);
    const onKey = (e) => {
      if (e.key === 'Escape') setPreviewFull(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [previewFull, draft.duration_ms]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = await saveLoadingSettings(draft);
      setDraft(saved);
      onLoadingSettingsChange?.(saved);
      onToast?.('Tema & durasi loading global berhasil disimpan!', 'success');
    } catch (err) {
      onToast?.(err?.message || 'Gagal menyimpan pengaturan loading.', 'warning');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setDraft({ ...DEFAULT_LOADING_SETTINGS });
    onToast?.('Draf dikembalikan ke UNNES Klasik (1.6 dtk). Tekan Simpan global untuk menerapkan.', 'info');
  };

  const isDirty =
    draft.theme !== loadingSettings.theme ||
    Number(draft.duration_ms) !== Number(loadingSettings.duration_ms) ||
    draft.tagline !== loadingSettings.tagline ||
    draft.status_text !== loadingSettings.status_text ||
    Boolean(draft.show_route) !== Boolean(loadingSettings.show_route) ||
    Boolean(draft.show_bar ?? true) !== Boolean(loadingSettings.show_bar ?? true) ||
    (draft.speed || 'normal') !== (loadingSettings.speed || 'normal');

  return (
    <div className="space-y-4">
      {/* Live Preview Stage */}
      <section className="surface-card overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-[#022638]">
              <Sparkles className="h-4 w-4 text-[#b78900]" />
              Pratinjau Loading Global
            </h2>
            <p className="text-[11px] text-slate-500">
              Perubahan berlaku untuk seluruh pengunjung begitu disimpan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewFull(true)}
              className="anim-press inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#0a3566]/20 bg-[#eef3f8] px-3 text-xs font-extrabold text-[#0a3566] hover:bg-[#dfe8f2]"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Putar fullscreen ({(draft.duration_ms / 1000).toFixed(1)} dtk)
            </button>
          </div>
        </div>

        <LoadingScreen settings={draft} compact />
      </section>

      {/* Controls: Duration + Copy + Route toggle */}
      <section className="surface-card space-y-4 rounded-2xl border border-slate-200/80 bg-white p-4">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="loading-duration-range" className="text-xs font-extrabold text-[#022638]">
              Durasi animasi memuat
            </label>
            <span className="num rounded-full bg-[#0a3566] px-2.5 py-0.5 text-[11px] font-extrabold text-[#f7ca14]">
              {(draft.duration_ms / 1000).toFixed(1)} detik ({draft.duration_ms} ms)
            </span>
          </div>
          <input
            id="loading-duration-range"
            type="range"
            min={300}
            max={5000}
            step={100}
            value={draft.duration_ms}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, duration_ms: Number(e.target.value) || 1600 }))
            }
            className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-[#0a3566]"
          />
          <div className="flex flex-wrap gap-1.5">
            {LOADING_DURATION_PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, duration_ms: p.value }))}
                className={`anim-press rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  Number(draft.duration_ms) === p.value
                    ? 'bg-[#0a3566] text-[#f7ca14]'
                    : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs">
            <span className="font-bold text-[#022638]">Subjudul (maks 60 karakter)</span>
            <input
              type="text"
              maxLength={60}
              value={draft.tagline}
              onChange={(e) => setDraft((prev) => ({ ...prev, tagline: e.target.value }))}
              placeholder="Anjem & Jastip Kampus Sekaran"
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-[#022638] outline-none focus:border-[#0a3566] focus:bg-white"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-bold text-[#022638]">Teks status (maks 40 karakter)</span>
            <input
              type="text"
              maxLength={40}
              value={draft.status_text}
              onChange={(e) => setDraft((prev) => ({ ...prev, status_text: e.target.value }))}
              placeholder="Menyiapkan layanan..."
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-[#022638] outline-none focus:border-[#0a3566] focus:bg-white"
            />
          </label>
        </div>

        <div className="space-y-2 border-t border-slate-100 pt-3">
          <span className="block text-xs font-extrabold text-[#022638]">Kecepatan animasi</span>
          <div className="grid grid-cols-3 gap-1.5">
            {LOADING_SPEED_PRESETS.map((sp) => (
              <button
                key={sp.id}
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, speed: sp.id }))}
                className={`anim-press h-8 rounded-xl text-[11px] font-bold transition-colors ${
                  (draft.speed || 'normal') === sp.id
                    ? 'bg-[#0a3566] text-[#f7ca14]'
                    : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {sp.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#022638]">
              <input
                type="checkbox"
                checked={Boolean(draft.show_route)}
                onChange={(e) => setDraft((prev) => ({ ...prev, show_route: e.target.checked }))}
                className="h-4 w-4 rounded border-slate-300 accent-[#0a3566]"
              />
              Tampilkan teks status
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#022638]">
              <input
                type="checkbox"
                checked={Boolean(draft.show_bar ?? true)}
                onChange={(e) => setDraft((prev) => ({ ...prev, show_bar: e.target.checked }))}
                className="h-4 w-4 rounded border-slate-300 accent-[#0a3566]"
              />
              Bar progres halus
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="anim-press inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className={`anim-press inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold shadow-xs disabled:opacity-60 ${
                isDirty
                  ? 'bg-[#0a3566] text-[#f7ca14] hover:bg-[#022638]'
                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
              }`}
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Menyimpan...' : isDirty ? 'Simpan global' : 'Tersimpan'}
            </button>
          </div>
        </div>
      </section>

      {/* 10 Theme Picker Grid */}
      <section className="surface-card space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-[#022638]">
            Pilih Tema Loading ({LOADING_THEMES.length} tema)
          </h3>
          <span className="text-[11px] font-semibold text-slate-500">
            Ketuk kartu untuk melihat pratinjau langsung
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {LOADING_THEMES.map((t, idx) => {
            const active = draft.theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, theme: t.id }))}
                className={`anim-card-press flex flex-col justify-between gap-2.5 rounded-2xl border p-3.5 text-left transition-all ${
                  active
                    ? 'border-[#0a3566] bg-[#f4f8fc] ring-2 ring-[#0a3566]/15'
                    : 'border-slate-200/85 bg-white hover:border-[#0a3566]/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="num text-[10px] font-extrabold text-slate-400">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="truncate text-xs font-extrabold text-[#022638]">
                        {t.name}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{t.desc}</p>
                  </div>
                  {active && (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0a3566] text-[#f7ca14]">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex h-9 w-12 items-center justify-center rounded-xl border border-slate-200/80"
                      style={{ backgroundColor: t.swatches[0] }}
                      aria-hidden="true"
                    >
                      <LdrsLoader
                        themeId={t.id}
                        size={
                          t.id === 'emerald-speed'
                            ? 34
                            : t.id === 'sunset-banaran'
                              ? 30
                              : t.id === 'neo-brutal'
                                ? 20
                                : 22
                        }
                        color={t.id === 'midnight-campus' ? t.swatches[2] : undefined}
                      />
                    </span>
                    <div className="flex items-center -space-x-1">
                      {t.swatches.map((hex, sIdx) => (
                        <span
                          key={`${t.id}-${sIdx}`}
                          className="h-4 w-4 rounded-full border-2 border-white shadow-xs"
                          style={{ backgroundColor: hex }}
                          aria-hidden="true"
                        />
                      ))}
                    </div>
                  </div>
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-slate-600">
                    {t.variant}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Fullscreen Preview Portal */}
      {previewFull &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="anim-fade fixed inset-0 z-[200]">
            <LoadingScreen settings={draft} onClosePreview={() => setPreviewFull(false)} />
          </div>,
          document.body
        )}
    </div>
  );
}
