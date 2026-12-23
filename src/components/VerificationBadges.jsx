import { Award, BadgeCheck } from 'lucide-react';
import { getDriverBadges } from '../data/unnes';

export function VerificationBadges({
  profile,
  isUnnesVerified,
  isAdminRecommended,
  compact = false,
  className = ''
}) {
  const derived = profile ? getDriverBadges(profile) : { isUnnesVerified: false, isAdminRecommended: false };
  const unnes = typeof isUnnesVerified === 'boolean' ? isUnnesVerified : derived.isUnnesVerified;
  const recommended = typeof isAdminRecommended === 'boolean' ? isAdminRecommended : derived.isAdminRecommended;

  if (!unnes && !recommended) return null;

  const sizeCls = compact
    ? 'px-1.5 py-0.5 text-[10px] gap-1'
    : 'px-2.5 py-0.5 text-[11px] gap-1';
  const iconCls = compact ? 'h-3 w-3' : 'h-3.5 w-3.5';

  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      {unnes && (
        <span
          title="Email resmi UNNES terverifikasi otomatis"
          className={`inline-flex items-center rounded-full border border-[#0a3566]/20 bg-[#e9eff6] font-extrabold text-[#0a3566] ${sizeCls}`}
        >
          <BadgeCheck className={`${iconCls} shrink-0 text-[#0a3566]`} />
          Terverifikasi UNNES
        </span>
      )}
      {recommended && (
        <span
          title="Direkomendasikan langsung oleh Admin Nesstip"
          className={`inline-flex items-center rounded-full border border-[#d4a400]/50 bg-[#f7ca14] font-extrabold text-[#022638] ${sizeCls}`}
        >
          <Award className={`${iconCls} shrink-0 text-[#022638]`} />
          Rekomendasi Admin
        </span>
      )}
    </span>
  );
}
