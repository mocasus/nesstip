-- =========================================================================
-- Nesstip — Migrasi v13: Tarif Stasiun Tawang/Poncol (23k-25k),
-- Konfirmasi Selesai Dua Arah (Customer & Driver), & Centang Sudah Bayar
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

alter table public.orders add column if not exists customer_confirmed_done boolean not null default false;
alter table public.orders add column if not exists driver_confirmed_done boolean not null default false;
alter table public.orders add column if not exists payment_claimed_at timestamptz;

insert into public.zones (id, name, area_group, base_fare, jastip_fee, sort_order, active)
values ('stasiun', 'Stasiun Tawang / Stasiun Poncol', 'Stasiun', 23000, 25000, 9, true)
on conflict (id) do update set
  name = excluded.name,
  area_group = excluded.area_group,
  base_fare = 23000,
  jastip_fee = 25000,
  sort_order = 9,
  active = true;
