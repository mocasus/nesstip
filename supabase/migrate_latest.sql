-- =========================================================================
-- Nesstip — Migrasi Lengkap (v2 + v3 + v4) untuk Database yang Sudah Ada
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. Migrasi v2: Koordinat peta Leaflet & payload QRIS Dinamis EMVCo
alter table public.profiles add column if not exists qris_payload text not null default '';
alter table public.orders add column if not exists driver_qris_payload text not null default '';
alter table public.orders add column if not exists pickup_lat double precision;
alter table public.orders add column if not exists pickup_lng double precision;
alter table public.orders add column if not exists dropoff_lat double precision;
alter table public.orders add column if not exists dropoff_lng double precision;
alter table public.orders add column if not exists distance_km real not null default 0;

-- 2. Migrasi v3: Auto-verifikasi driver email UNNES (2-tier badge)
alter table public.profiles add column if not exists is_unnes_verified boolean not null default false;
alter table public.profiles add column if not exists is_admin_recommended boolean not null default false;
alter table public.orders add column if not exists driver_is_unnes_verified boolean not null default false;
alter table public.orders add column if not exists driver_is_admin_recommended boolean not null default false;

create or replace function public.is_unnes_email(addr text)
returns boolean
language sql
immutable
as $$
  select lower(trim(coalesce(addr, ''))) ~ '@([a-z0-9-]+\.)*unnes\.ac\.id$';
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_email text := coalesce(new.email, '');
  v_is_unnes boolean := public.is_unnes_email(v_email);
begin
  insert into public.profiles (
    id, email, full_name, avatar_url, role, driver_status, is_unnes_verified
  )
  values (
    new.id,
    v_email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(coalesce(v_email, 'user'), '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture', ''),
    case when v_is_unnes then 'driver' else 'customer' end,
    case when v_is_unnes then 'approved' else 'none' end,
    v_is_unnes
  )
  on conflict (id) do update set
    email = excluded.email,
    avatar_url = case when excluded.avatar_url <> '' then excluded.avatar_url else public.profiles.avatar_url end,
    is_unnes_verified = public.profiles.is_unnes_verified or excluded.is_unnes_verified,
    driver_status = case
      when excluded.is_unnes_verified and public.profiles.driver_status in ('none', 'pending') then 'approved'
      else public.profiles.driver_status
    end,
    role = case
      when excluded.is_unnes_verified and public.profiles.role = 'customer' then 'driver'
      else public.profiles.role
    end,
    updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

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
    if new.driver_status = 'approved' and old.driver_status <> 'approved' and not public.is_unnes_email(old.email) then
      new.driver_status := old.driver_status;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_privileges on public.profiles;
create trigger trg_protect_profile_privileges
  before update on public.profiles
  for each row execute procedure public.protect_profile_privileges();

update public.profiles
set
  is_unnes_verified = true,
  role = case when role = 'customer' then 'driver' else role end,
  driver_status = case when driver_status in ('none', 'pending') then 'approved' else driver_status end
where public.is_unnes_email(email);

-- 3. Migrasi acuan tarif zona terbaru (Anjem mulai Rp 7.000, Jastip mulai Rp 6.000, Patemon Rp 7.000)
update public.zones set base_fare = 7000, jastip_fee = 6000 where id in ('kampus', 'sekaran', 'banaran');
update public.zones set base_fare = 7000, jastip_fee = 7000 where id = 'patemon';

-- 4. Migrasi v4: Hitung ulang rating_avg & rating_count driver secara otomatis
create or replace function public.recalc_driver_rating()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_driver uuid := coalesce(new.driver_id, old.driver_id);
  v_avg real;
  v_count integer;
begin
  if v_driver is null then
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
  after insert or update of rating, driver_id on public.orders
  for each row execute procedure public.recalc_driver_rating();
