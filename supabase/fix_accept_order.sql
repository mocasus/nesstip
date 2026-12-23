-- =========================================================================
-- Nesstip — FIX LENGKAP: Error `record "new" has no field "admin_verify_status"`
-- + Fix Ambil Order (v5 columns + private KTM bucket + RLS + trigger rating)
-- Aman dijalankan berkali-kali. Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. Pastikan SEMUA kolom v5 ada (penyebab error admin_verify_status!)
alter table public.orders add column if not exists customer_live_lat double precision;
alter table public.orders add column if not exists customer_live_lng double precision;
alter table public.orders add column if not exists customer_live_updated_at timestamptz;

alter table public.profiles add column if not exists admin_verify_status text not null default 'none';
alter table public.profiles add column if not exists admin_verify_note text not null default '';
alter table public.profiles add column if not exists admin_verify_doc_url text not null default '';
alter table public.profiles add column if not exists admin_verify_requested_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'profiles_admin_verify_status_check'
  ) then
    alter table public.profiles
      add constraint profiles_admin_verify_status_check
      check (admin_verify_status in ('none', 'pending', 'approved', 'rejected'));
  end if;
end $$;

-- 2. Bucket privat untuk foto KTM / identitas pengajuan Rekomendasi Admin
insert into storage.buckets (id, name, public)
values ('driver-ktm', 'driver-ktm', false)
on conflict (id) do update set public = false;

drop policy if exists "driver_ktm_read_owner_admin" on storage.objects;
create policy "driver_ktm_read_owner_admin" on storage.objects for select using (
  bucket_id = 'driver-ktm' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_admin()
  )
);

drop policy if exists "driver_ktm_insert_owner" on storage.objects;
create policy "driver_ktm_insert_owner" on storage.objects for insert with check (
  bucket_id = 'driver-ktm' and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "driver_ktm_update_owner" on storage.objects;
create policy "driver_ktm_update_owner" on storage.objects for update using (
  bucket_id = 'driver-ktm' and (storage.foldername(name))[1] = auth.uid()::text
);

-- 3. Policy READ & UPDATE orders eksplisit (USING + WITH CHECK)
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

-- 4. Trigger anti ambil order sendiri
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

-- 5. Trigger rating hanya jalan ketika rating benar-benar diisi/diubah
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

-- 6. Proteksi privilege profiles (sekarang kolom admin_verify_status sudah pasti ada)
create or replace function public.protect_profile_privileges()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.is_admin_recommended := old.is_admin_recommended;
    new.is_unnes_verified := old.is_unnes_verified or public.is_unnes_email(old.email);
    if old.role <> 'admin' and new.role = 'admin' then
      new.role := old.role;
    end if;
    if new.driver_status = 'approved' and old.driver_status <> 'approved' then
      if coalesce(trim(new.qris_url), '') = '' and coalesce(trim(new.qris_payload), '') = '' then
        raise exception 'Wajib mengunggah QRIS terlebih dahulu untuk mengaktifkan mode driver.';
      end if;
    end if;
    if new.admin_verify_status in ('approved', 'rejected') and old.admin_verify_status <> new.admin_verify_status then
      new.admin_verify_status := old.admin_verify_status;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_privileges on public.profiles;
create trigger trg_protect_profile_privileges
  before update on public.profiles
  for each row execute procedure public.protect_profile_privileges();
