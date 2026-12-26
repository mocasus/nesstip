import { buildCsWaUrl, CS_WA_PHONE } from '../data/unnes';
import { WhatsAppIcon } from './WhatsAppIcon';

export function CsSupportButton({ variant = 'pill', label = 'CS WA', message, className = '' }) {
  const href = buildCsWaUrl(message);

  if (variant === 'link') {
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        aria-label={`Hubungi CS Nesstip via WhatsApp ${CS_WA_PHONE}`}
        className={`anim-press inline-flex items-center gap-1.5 font-bold text-[#128C7E] hover:underline ${className}`}
      >
        <WhatsAppIcon className="h-3.5 w-3.5 shrink-0 text-[#25D366]" />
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
        className={`anim-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#25D366]/30 bg-[#25D366]/10 text-[#128C7E] hover:bg-[#25D366]/20 ${className}`}
      >
        <WhatsAppIcon className="h-4 w-4 text-[#16A34A]" />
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
      className={`anim-press inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 text-xs font-extrabold text-[#022638] shadow-sm hover:bg-[#20bd5a] ${className}`}
    >
      <WhatsAppIcon className="h-4 w-4 shrink-0" />
      <span>{label}</span>
    </a>
  );
}
