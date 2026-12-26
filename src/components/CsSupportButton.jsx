import { Headphones } from 'lucide-react';
import { buildCsWaUrl, CS_WA_PHONE } from '../data/unnes';

export function CsSupportButton({ floating = true, label = 'CS WA', message, className = '' }) {
  const href = buildCsWaUrl(message);

  if (!floating) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        aria-label={`Hubungi CS Nesstip via WhatsApp ${CS_WA_PHONE}`}
        className={`anim-press inline-flex items-center gap-1.5 text-emerald-700 hover:underline ${className}`}
      >
        <Headphones className="h-3.5 w-3.5 shrink-0" />
        <span>{label}</span>
      </a>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      title={`Bantuan CS Nesstip (WA: ${CS_WA_PHONE})`}
      aria-label={`Hubungi Customer Service Nesstip via WhatsApp ${CS_WA_PHONE}`}
      className={`anim-press fixed bottom-[84px] right-4 z-20 inline-flex h-11 items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-600 px-3.5 text-xs font-extrabold text-white shadow-lg shadow-emerald-900/20 hover:bg-emerald-700 md:bottom-6 md:right-6 md:px-4 ${className}`}
    >
      <Headphones className="h-4 w-4 shrink-0" />
      <span className="hidden sm:inline">{label}</span>
      <span className="sm:hidden">CS</span>
    </a>
  );
}
