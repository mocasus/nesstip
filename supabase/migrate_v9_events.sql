-- =========================================================================
-- Nesstip — Migrasi v9: Fitur Event Kampus di Tabel Announcements
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

alter table public.announcements add column if not exists event_date timestamptz;
alter table public.announcements add column if not exists location text not null default '';
alter table public.announcements add column if not exists cta_label text not null default '';
alter table public.announcements add column if not exists cta_url text not null default '';

-- Izinkan nilai tone = 'event' selain 'info', 'promo', 'alert'
do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.announcements'::regclass
      and conname = 'announcements_tone_check'
  ) then
    alter table public.announcements drop constraint announcements_tone_check;
  end if;
  alter table public.announcements
    add constraint announcements_tone_check
    check (tone in ('info', 'promo', 'alert', 'event'));
end $$;
