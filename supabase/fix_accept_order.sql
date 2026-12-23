-- =========================================================================
-- Nesstip — Fix Ambil Order (RLS + Trigger Rating + Cek Orderan)
-- Aman dijalankan berkali-kali. Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. Pastikan policy READ & UPDATE orders jelas (USING + WITH CHECK)
drop policy if exists "orders_read_relevant" on public.orders;
create policy "orders_read_relevant" on public.orders for select using (
  auth.uid() is not null and (
    customer_id = auth.uid()
    or driver_id = auth.uid()
    or (status = 'open' and public.is_approved_driver())
    or public.is_admin()
  )
);

drop policy if exists "orders_update_parties" on public.orders;
create policy "orders_update_parties" on public.orders for update
using (
  auth.uid() is not null and (
    customer_id = auth.uid()
    or driver_id = auth.uid()
    or (status = 'open' and public.is_approved_driver())
    or public.is_admin()
  )
)
with check (
  auth.uid() is not null and (
    customer_id = auth.uid()
    or driver_id = auth.uid()
    or (status = 'open' and public.is_approved_driver())
    or public.is_admin()
  )
);

-- 2. Trigger anti ambil order sendiri (aman & pesan jelas)
create or replace function public.prevent_self_accept_order()
returns trigger
language plpgsql
as $$
begin
  if new.driver_id is not null and new.customer_id is not null and new.driver_id = new.customer_id then
    raise exception 'Tidak dapat mengambil pesanan sendiri.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_self_accept_order on public.orders;
create trigger trg_prevent_self_accept_order
  before insert or update of driver_id on public.orders
  for each row execute procedure public.prevent_self_accept_order();

-- 3. Trigger rating hanya jalan ketika rating benar-benar diisi/diubah
create or replace function public.recalc_driver_rating()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_driver uuid := new.driver_id;
  v_avg real;
  v_count integer;
begin
  if v_driver is null or new.rating is null then
    return new;
  end if;

  select
    coalesce(round(avg(rating)::numeric, 2), 5.0)::real,
    count(*)::integer
  into v_avg, v_count
  from public.orders
  where driver_id = v_driver and rating is not null;

  update public.profiles
  set rating_avg = v_avg, rating_count = v_count, updated_at = now()
  where id = v_driver;

  return new;
end;
$$;

drop trigger if exists trg_recalc_driver_rating on public.orders;
create trigger trg_recalc_driver_rating
  after insert or update of rating on public.orders
  for each row execute procedure public.recalc_driver_rating();

-- 4. Cek cepat orderan yang tadi gagal diambil (lihat customer_id vs driver_id)
select id, customer_name, customer_id, driver_id, status
from public.orders
where id = 'ns_my0jcb7i_3la1e'
   or customer_name ilike '%sponge%'
order by created_at desc
limit 5;
