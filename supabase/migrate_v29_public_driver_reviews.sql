-- =========================================================================
-- Nesstip — Migrasi v29: Statistik & Ulasan Driver Publik (Aman RLS)
-- Tujuan:
--   Agar SEMUA user/customer lain dapat melihat jumlah order selesai,
--   rating rata-rata, jumlah ulasan, dan teks ulasan driver secara nyata
--   TANPA membuka data pesanan privat orang lain (alamat, WA, koordinat,
--   bukti transfer tetap terkunci RLS).
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. RPC statistik agregat semua driver aktif
create or replace function public.get_driver_public_stats()
returns table (
  driver_id uuid,
  completed_count integer,
  rating_count integer,
  rating_avg numeric(3, 2)
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id as driver_id,
    coalesce(
      (select count(*)::integer from public.orders o where o.driver_id = p.id and o.status = 'completed'),
      0
    ) as completed_count,
    coalesce(
      (select count(*)::integer from public.orders o where o.driver_id = p.id and o.status = 'completed' and o.rating is not null),
      0
    ) as rating_count,
    coalesce(
      (select round(avg(o.rating)::numeric, 2) from public.orders o where o.driver_id = p.id and o.status = 'completed' and o.rating is not null),
      5.00
    )::numeric(3, 2) as rating_avg
  from public.profiles p
  where p.driver_status = 'approved'
    and p.role <> 'admin';
$$;

grant execute on function public.get_driver_public_stats() to anon, authenticated;

-- 2. RPC ulasan publik per driver (hanya nama depan + rating + ulasan + jenis layanan + tanggal)
create or replace function public.get_driver_public_reviews(
  p_driver_id uuid,
  p_limit integer default 20
)
returns table (
  id text,
  customer_name text,
  rating integer,
  review text,
  service_type text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    o.id::text as id,
    split_part(coalesce(nullif(btrim(o.customer_name), ''), 'Mahasiswa'), ' ', 1) as customer_name,
    o.rating::integer as rating,
    coalesce(o.review, '') as review,
    coalesce(o.service_type, 'anjem') as service_type,
    coalesce(o.updated_at, o.created_at) as created_at
  from public.orders o
  where o.driver_id = p_driver_id
    and o.status = 'completed'
    and o.rating is not null
  order by coalesce(o.updated_at, o.created_at) desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

grant execute on function public.get_driver_public_reviews(uuid, integer) to anon, authenticated;

-- 3. Sinkronkan ulang kolom rating_avg & rating_count di profiles untuk driver lama
update public.profiles p
set
  rating_count = coalesce(s.cnt, 0),
  rating_avg = coalesce(s.avg_r, 5.0)
from (
  select
    driver_id,
    count(*)::integer as cnt,
    round(avg(rating)::numeric, 2)::real as avg_r
  from public.orders
  where status = 'completed'
    and driver_id is not null
    and rating is not null
  group by driver_id
) s
where p.id = s.driver_id;
