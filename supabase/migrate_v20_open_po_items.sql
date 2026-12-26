-- =========================================================================
-- Nesstip — Migrasi v20: Open PO Per-Item Logic (Mie Gacoan / Jastip Bareng)
-- & Realtime Lengkap
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. Biaya tambahan opsional per item ekstra di atas 1 item (0 = flat per orang)
alter table public.jastip_pools
  add column if not exists fee_per_item integer not null default 0 check (fee_per_item >= 0);

-- 2. Rincian item terstruktur (JSON array) & jumlah pcs pada pesanan peserta PO
alter table public.jastip_pool_orders
  add column if not exists items_json jsonb not null default '[]'::jsonb;

alter table public.jastip_pool_orders
  add column if not exists item_count integer not null default 0;

-- 3. Pastikan payload Realtime lengkap pada INSERT/UPDATE/DELETE
alter table public.jastip_pools replica identity full;
alter table public.jastip_pool_orders replica identity full;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'jastip_pools') then
    alter publication supabase_realtime add table public.jastip_pools;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'jastip_pool_orders') then
    alter publication supabase_realtime add table public.jastip_pool_orders;
  end if;
end $$;
