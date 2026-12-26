import { Headphones } from 'lucide-react';
import { buildCsWaUrl, CS_WA_PHONE } from '../data/unnes';

export function CsSupportButton({ variant = 'pill', label = 'CS WA', message, className = '' }) {
  const href = buildCsWaUrl(message);

  if (variant === 'link') {
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        aria-label={`Hubungi CS Nesstip via WhatsApp ${CS_WA_PHONE}`}
        className={`anim-press inline-flex items-center gap-1.5 font-bold text-emerald-700 hover:underline ${className}`}
      >
        <Headphones className="h-3.5 w-3.5 shrink-0" />
        <span>{label}</span>
      </a>
    );
  }

  if (variant === 'icon') {
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        title={`Bantuan CS Nesstip (WA: ${CS_WA_PHONE})`}
        aria-label={`Hubungi Customer Service Nesstip via WhatsApp ${CS_WA_PHONE}`}
        className={`anim-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 ${className}`}
      >
        <Headphones className="h-4 w-4" />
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
      className={`anim-press inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 ${className}`}
    >
      <Headphones className="h-4 w-4 shrink-0" />
      <span>{label}</span>
    </a>
  );
}
