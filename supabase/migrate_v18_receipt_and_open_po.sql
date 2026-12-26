-- =========================================================================
-- Nesstip — Migrasi v18: Foto Struk Jastip & Open PO Jastip Bareng
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. Kolom foto struk / nota belanja pada tabel orders
alter table public.orders add column if not exists receipt_url text not null default '';

-- Bucket publik untuk foto struk belanja jastip (hanya user login yang bisa upload)
insert into storage.buckets (id, name, public)
values ('jastip-receipts', 'jastip-receipts', true)
on conflict (id) do update set public = true;

drop policy if exists "jastip_receipts_read" on storage.objects;
create policy "jastip_receipts_read" on storage.objects for select using (
  bucket_id = 'jastip-receipts'
);

drop policy if exists "jastip_receipts_write" on storage.objects;
create policy "jastip_receipts_write" on storage.objects for insert with check (
  bucket_id = 'jastip-receipts' and auth.uid() is not null
);

drop policy if exists "jastip_receipts_update" on storage.objects;
create policy "jastip_receipts_update" on storage.objects for update using (
  bucket_id = 'jastip-receipts' and auth.uid() is not null
);

-- 2. Tabel Open PO Jastip (host driver membuka slot titip bareng)
create table if not exists public.jastip_pools (
  id text primary key,
  host_id uuid not null references public.profiles(id) on delete cascade,
  host_name text not null default 'Jastiper UNNES',
  host_avatar text not null default '',
  place_name text not null,
  delivery_area text not null default 'Sekaran / Kampus UNNES',
  note text not null default '',
  fee_per_person integer not null default 4000,
  max_slots integer not null default 5 check (max_slots >= 1 and max_slots <= 20),
  closes_at timestamptz not null,
  status text not null default 'open' check (status in ('open', 'closed', 'completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists jastip_pools_status_idx on public.jastip_pools (status, closes_at desc);

-- 3. Tabel Peserta Open PO Jastip
create table if not exists public.jastip_pool_orders (
  id text primary key,
  pool_id text not null references public.jastip_pools(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  customer_name text not null default 'Mahasiswa UNNES',
  items_text text not null,
  dropoff_detail text not null,
  payment_method text not null default 'qris' check (payment_method in ('qris', 'cod')),
  item_total integer not null default 0,
  receipt_url text not null default '',
  status text not null default 'joined' check (status in ('joined', 'bought', 'delivered', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists jastip_pool_orders_pool_idx on public.jastip_pool_orders (pool_id, created_at asc);
create index if not exists jastip_pool_orders_customer_idx on public.jastip_pool_orders (customer_id, created_at desc);

-- 4. Row Level Security (RLS)
alter table public.jastip_pools enable row level security;
alter table public.jastip_pool_orders enable row level security;

drop policy if exists "jastip_pools_read_auth" on public.jastip_pools;
create policy "jastip_pools_read_auth" on public.jastip_pools
  for select using (auth.uid() is not null);

drop policy if exists "jastip_pools_insert_driver" on public.jastip_pools;
create policy "jastip_pools_insert_driver" on public.jastip_pools
  for insert with check (
    auth.uid() = host_id and (public.is_approved_driver() or public.is_admin())
  );

drop policy if exists "jastip_pools_update_host_or_admin" on public.jastip_pools;
create policy "jastip_pools_update_host_or_admin" on public.jastip_pools
  for update using (auth.uid() = host_id or public.is_admin());

drop policy if exists "jastip_pools_delete_host_or_admin" on public.jastip_pools;
create policy "jastip_pools_delete_host_or_admin" on public.jastip_pools
  for delete using (auth.uid() = host_id or public.is_admin());

-- Peserta boleh melihat daftar gabung di pool miliknya atau yang ia host (atau admin);
-- juga izinkan select ringkas count untuk pool terbuka via fungsi RPC agar privasi terjaga.
drop policy if exists "jastip_pool_orders_select" on public.jastip_pool_orders;
create policy "jastip_pool_orders_select" on public.jastip_pool_orders
  for select using (
    auth.uid() = customer_id
    or public.is_admin()
    or exists (
      select 1 from public.jastip_pools p
      where p.id = pool_id and p.host_id = auth.uid()
    )
  );

drop policy if exists "jastip_pool_orders_insert_self" on public.jastip_pool_orders;
create policy "jastip_pool_orders_insert_self" on public.jastip_pool_orders
  for insert with check (
    auth.uid() = customer_id
    and exists (
      select 1 from public.jastip_pools p
      where p.id = pool_id and p.status = 'open'
    )
  );

drop policy if exists "jastip_pool_orders_update_parties" on public.jastip_pool_orders;
create policy "jastip_pool_orders_update_parties" on public.jastip_pool_orders
  for update using (
    auth.uid() = customer_id
    or public.is_admin()
    or exists (
      select 1 from public.jastip_pools p
      where p.id = pool_id and p.host_id = auth.uid()
    )
  );

-- RPC aman untuk menghitung jumlah slot terisi per pool tanpa membocorkan isi pesanan peserta lain
create or replace function public.get_jastip_pool_counts(pool_ids text[])
returns table(pool_id text, filled_count integer)
language sql
security definer stable set search_path = public
as $$
  select o.pool_id, count(*)::integer as filled_count
  from public.jastip_pool_orders o
  where o.pool_id = any(pool_ids) and o.status <> 'cancelled'
  group by o.pool_id;
$$;

revoke all on function public.get_jastip_pool_counts(text[]) from public;
grant execute on function public.get_jastip_pool_counts(text[]) to authenticated, service_role;

-- 5. Realtime publication (aman idempotent)
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'jastip_pools') then
    alter publication supabase_realtime add table public.jastip_pools;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'jastip_pool_orders') then
    alter publication supabase_realtime add table public.jastip_pool_orders;
  end if;
end $$;
