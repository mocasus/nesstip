-- =========================================================================
-- Nesstip — Migrasi v30: Kontak WA 2 Arah (Order Aktif) & Rating 2 Arah
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. Pastikan kolom rating 2 arah lengkap + constraint 1..5
alter table public.orders add column if not exists rating integer;
alter table public.orders add column if not exists review text default '';
alter table public.orders add column if not exists customer_rating integer;
alter table public.orders add column if not exists customer_review text default '';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'orders_customer_rating_check') then
    alter table public.orders
      add constraint orders_customer_rating_check
      check (customer_rating is null or (customer_rating between 1 and 5));
  end if;
end $$;

-- 2. RPC aman untuk nomor WA 2 arah (HANYA muncul untuk pihak order setelah ada driver!)
create or replace function public.get_order_counterparty_contact(p_order_id text)
returns table (
  id uuid,
  full_name text,
  phone text,
  vehicle_info text,
  avatar_url text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders%rowtype;
  v_target uuid;
begin
  if v_uid is null then
    return;
  end if;

  select * into v_order from public.orders where orders.id::text = p_order_id limit 1;
  if not found then
    return;
  end if;

  if v_order.driver_id is null or v_order.status not in ('accepted', 'heading', 'in_progress', 'completed') then
    return;
  end if;

  if v_uid = v_order.customer_id then
    v_target := v_order.driver_id;
  elsif v_uid = v_order.driver_id then
    v_target := v_order.customer_id;
  elsif public.is_admin() then
    v_target := v_order.customer_id;
  else
    return;
  end if;

  return query
    select p.id, p.full_name, coalesce(p.phone, ''), coalesce(p.vehicle_info, ''), coalesce(p.avatar_url, '')
    from public.profiles p
    where p.id = v_target
    limit 1;
end;
$$;

grant execute on function public.get_order_counterparty_contact(text) to authenticated;

-- 3. RPC statistik rating publik customer (dipakai driver saat melihat order masuk/aktif)
create or replace function public.get_customer_public_stats(p_customer_id uuid)
returns table (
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
    count(*) filter (where o.status = 'completed')::integer as completed_count,
    count(*) filter (where o.status = 'completed' and o.customer_rating between 1 and 5)::integer as rating_count,
    coalesce(
      round(avg(o.customer_rating) filter (where o.status = 'completed' and o.customer_rating between 1 and 5)::numeric, 2),
      0
    )::numeric(3, 2) as rating_avg
  from public.orders o
  where o.customer_id = p_customer_id;
$$;

grant execute on function public.get_customer_public_stats(uuid) to authenticated;

-- 4. Sinkron otomatis rating_avg & rating_count driver setiap orders.rating diperbarui
create or replace function public.sync_driver_rating_from_orders()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.driver_id is not null and (new.rating is distinct from old.rating or new.status is distinct from old.status) then
    update public.profiles p
    set
      rating_count = coalesce((
        select count(*)::integer from public.orders o
        where o.driver_id = new.driver_id and o.status = 'completed' and o.rating between 1 and 5
      ), 0),
      rating_avg = coalesce((
        select round(avg(o.rating)::numeric, 2)::real from public.orders o
        where o.driver_id = new.driver_id and o.status = 'completed' and o.rating between 1 and 5
      ), 5.0)
    where p.id = new.driver_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sync_driver_rating_from_orders on public.orders;
create trigger trg_sync_driver_rating_from_orders
  after update of rating, status on public.orders
  for each row execute function public.sync_driver_rating_from_orders();
