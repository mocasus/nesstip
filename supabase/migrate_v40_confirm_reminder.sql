-- =========================================================================
-- Nesstip — Migrasi v40: Kolom Pencatat Pengingat WA Konfirmasi Selesai
-- Aman dijalankan ulang (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

alter table public.orders
  add column if not exists confirm_reminder_sent_at timestamptz;

create index if not exists orders_confirm_reminder_idx
  on public.orders (status, updated_at)
  where status in ('accepted', 'heading', 'in_progress')
    and (customer_confirmed_done is true or driver_confirmed_done is true);
