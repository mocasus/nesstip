-- =========================================================================
-- Nesstip — Migrasi v31: Kolom Pelacak Reminder Re-engagement (Email & WA)
-- Melacak siapa yang sudah dikirimi reminder agar tidak dobel/spam.
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

alter table public.profiles add column if not exists reminder_email_sent_at timestamptz;
alter table public.profiles add column if not exists reminder_wa_sent_at timestamptz;
alter table public.profiles add column if not exists reminder_opt_out boolean not null default false;

create index if not exists profiles_reminder_email_idx on public.profiles (reminder_email_sent_at);
create index if not exists profiles_reminder_wa_idx on public.profiles (reminder_wa_sent_at);
