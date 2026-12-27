import { useEffect, useState } from 'react';
import { Ban, Clock, LogOut, ShieldAlert } from 'lucide-react';
import { buildCsWaUrl, CS_WA_PHONE } from '../data/unnes';
import { WhatsAppIcon } from './WhatsAppIcon';

function formatLeft(untilMs, nowMs) {
  const diff = Math.max(0, untilMs - nowMs);
  if (diff <= 0) return 'sebentar lagi';
  const totalMin = Math.ceil(diff / 60_000);
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  if (days > 0) return `${days} hari ${hours} jam`;
  if (hours > 0) return `${hours} jam ${mins} menit`;
  return `${Math.max(1, mins)} menit`;
}

export function AccountStatusScreen({ profile, onLogout }) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const untilDate = profile?.suspended_until ? new Date(profile.suspended_until) : null;
  const untilMs = untilDate && !Number.isNaN(untilDate.getTime()) ? untilDate.getTime() : 0;
  const isBanned = Boolean(untilDate && untilDate.getFullYear() >= 2090);

  useEffect(() => {
    if (isBanned || !untilMs) return undefined;
    const t = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [isBanned, untilMs]);

  const untilLabel =
    untilDate && !Number.isNaN(untilDate.getTime())
      ? untilDate.toLocaleString('id-ID', {
          timeZone: 'Asia/Jakarta',
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        })
      : '';

  const appealMsg = [
    `Halo CS Nesstip, saya ingin mengajukan ${isBanned ? 'banding banned permanen' : 'banding suspend sementara'}.`,
    profile?.full_name ? `Nama: ${profile.full_name}` : '',
    profile?.email ? `Email: ${profile.email}` : '',
    profile?.suspend_reason ? `Alasan tercatat: ${profile.suspend_reason}` : ''
  ]
    .filter(Boolean)
    .join('\n');

  // Fullscreen lock screen for permanently banned accounts
  if (isBanned) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f8fafc] px-4 py-10 text-[#022638]">
        <div className="w-full max-w-md space-y-6 rounded-3xl border border-rose-200 bg-white p-6 text-center shadow-sm sm:p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
            <Ban className="h-7 w-7" />
          </div>

          <div className="space-y-1.5">
            <h1 className="text-xl font-extrabold tracking-tight text-[#022638] sm:text-2xl">
              Akun Dibanned Permanen
            </h1>
            <p className="text-sm leading-relaxed text-slate-600">
              Akses akun ini telah dihentikan dari Nesstip dan tidak dapat membuat pesanan, menjadi driver, maupun mengakses Open PO dan Arisan.
            </p>
          </div>

          <div className="space-y-2 rounded-2xl border border-rose-100 bg-rose-50/70 p-4 text-left text-sm">
            <div className="flex items-center justify-between gap-2 text-xs text-rose-900/75">
              <span className="font-bold">Akun</span>
              <span className="truncate font-semibold">{profile?.email || profile?.full_name || '-'}</span>
            </div>
            <div className="border-t border-rose-200/60 pt-2">
              <div className="text-xs font-bold text-rose-900/75">Alasan pembatasan</div>
              <p className="mt-0.5 font-semibold leading-relaxed text-rose-900">
                {profile?.suspend_reason || 'Pelanggaran ketentuan layanan Nesstip.'}
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <a
              href={buildCsWaUrl(appealMsg)}
              target="_blank"
              rel="noreferrer"
              className="anim-press inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 text-sm font-extrabold text-[#022638] hover:bg-[#20bd5a]"
            >
              <WhatsAppIcon className="h-4 w-4 shrink-0" />
              <span>Ajukan Banding via CS WA</span>
            </a>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="anim-press inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-4 w-4" />
                <span>Keluar dari akun</span>
              </button>
            )}
          </div>

          <p className="text-xs text-slate-400">
            Butuh klarifikasi? Hubungi CS Nesstip di WhatsApp ({CS_WA_PHONE}).
          </p>
        </div>
      </div>
    );
  }

  // Clear, informative inline banner card for temporary suspensions
  return (
    <div className="mb-5 overflow-hidden rounded-2xl border border-amber-300 bg-white shadow-xs">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-extrabold text-[#022638] sm:text-base">
                Akun sedang disuspend sementara
              </h2>
              {untilMs > 0 && (
                <span className="num inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                  <Clock className="h-3 w-3" />
                  Sisa {formatLeft(untilMs, nowMs)}
                </span>
              )}
            </div>

            {untilLabel && (
              <p className="text-xs font-semibold text-slate-600 sm:text-sm">
                Akses order &amp; mode driver dibuka kembali pada <strong>{untilLabel} WIB</strong>.
              </p>
            )}

            {profile?.suspend_reason && (
              <p className="rounded-xl bg-amber-50/80 px-3 py-2 text-xs leading-relaxed text-amber-950 sm:text-[13px]">
                <strong>Alasan:</strong> {profile.suspend_reason}
              </p>
            )}

            <p className="text-xs text-slate-500">
              Kamu tetap bisa melihat riwayat pesanan lama. Pembuatan order baru dan penerimaan order sebagai driver dijeda sampai masa suspend berakhir.
            </p>
          </div>
        </div>

        <a
          href={buildCsWaUrl(appealMsg)}
          target="_blank"
          rel="noreferrer"
          className="anim-press inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 text-xs font-extrabold text-[#022638] hover:bg-[#20bd5a] sm:text-sm"
        >
          <WhatsAppIcon className="h-4 w-4 shrink-0" />
          <span>Ajukan Banding</span>
        </a>
      </div>
    </div>
  );
}
