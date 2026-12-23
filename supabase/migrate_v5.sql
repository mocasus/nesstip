-- =========================================================================
-- Nesstip — Migrasi v5: Live GPS Pemesan & Pengajuan Verifikasi Admin (KTM)
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. Live GPS pemesan di tabel orders
alter table public.orders add column if not exists customer_live_lat double precision;
alter table public.orders add column if not exists customer_live_lng double precision;
alter table public.orders add column if not exists customer_live_updated_at timestamptz;

-- 2. Progress pengajuan badge Rekomendasi Admin + KTM di tabel profiles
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

-- 3. Perbarui proteksi privilege agar user hanya bisa mengajukan 'pending'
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
    if new.admin_verify_status = 'approved' and old.admin_verify_status <> 'approved' then
      new.admin_verify_status := old.admin_verify_status;
    end if;
    if new.admin_verify_status = 'rejected' and old.admin_verify_status <> 'rejected' then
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

-- 4. Sinkronisasi avatar Google terbaru saat user login ulang
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_email text := coalesce(new.email, '');
  v_is_unnes boolean := public.is_unnes_email(v_email);
  v_avatar text := coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture', '');
begin
  insert into public.profiles (
    id, email, full_name, avatar_url, role, driver_status, is_unnes_verified
  )
  values (
    new.id,
    v_email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(coalesce(v_email, 'user'), '@', 1)),
    v_avatar,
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

-- 5. Bucket privat untuk foto KTM / identitas pengajuan Rekomendasi Admin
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
