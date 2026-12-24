-- =========================================================================
-- Nesstip — Migrasi v14: Jadwal Booking, Driver Favorit, & Suspend Akun
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. Booking / Jadwal Anjem & Jastip
alter table public.orders add column if not exists scheduled_at timestamptz;
create index if not exists orders_scheduled_idx on public.orders (scheduled_at) where scheduled_at is not null;

-- 2. Suspend / Blacklist Sementara (Admin-only)
alter table public.profiles add column if not exists suspended_until timestamptz;
alter table public.profiles add column if not exists suspend_reason text not null default '';

-- Perketat proteksi privilege agar non-admin tidak bisa mencabut suspend sendiri
create or replace function public.protect_profile_privileges()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.is_admin_recommended := old.is_admin_recommended;
    new.is_unnes_verified := old.is_unnes_verified or public.is_unnes_email(old.email);
    new.rating_avg := old.rating_avg;
    new.rating_count := old.rating_count;
    new.suspended_until := old.suspended_until;
    new.suspend_reason := old.suspend_reason;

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

-- 3. Driver Favorit / Langganan
create table if not exists public.favorite_drivers (
  user_id uuid not null references public.profiles(id) on delete cascade,
  driver_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, driver_id)
);

alter table public.favorite_drivers enable row level security;

drop policy if exists "fav_drivers_read_own" on public.favorite_drivers;
create policy "fav_drivers_read_own" on public.favorite_drivers for select using (auth.uid() = user_id);

drop policy if exists "fav_drivers_insert_own" on public.favorite_drivers;
create policy "fav_drivers_insert_own" on public.favorite_drivers for insert with check (auth.uid() = user_id);

drop policy if exists "fav_drivers_delete_own" on public.favorite_drivers;
create policy "fav_drivers_delete_own" on public.favorite_drivers for delete using (auth.uid() = user_id);
