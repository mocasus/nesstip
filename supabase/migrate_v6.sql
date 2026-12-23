-- =========================================================================
-- Nesstip — Migrasi v6:
-- 1. Larang driver mengambil pesanan sendiri (server-side)
-- 2. Aktivasi driver wajib upload QRIS (semua user mulai sebagai customer)
-- 3. Tabel pengumuman kampus (Admin -> Lobby & Beranda)
-- 4. RPC publik non-PII untuk Lobby (Driver Aktif + Badge + Rating + Feed)
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. Cegah driver mengambil pesanan sendiri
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

-- 2. User baru (termasuk UNNES) mulai sebagai customer; is_unnes_verified tetap otomatis true
alter table public.profiles add column if not exists admin_verify_status text not null default 'none';
alter table public.profiles add column if not exists admin_verify_note text not null default '';
alter table public.profiles add column if not exists admin_verify_doc_url text not null default '';
alter table public.profiles add column if not exists admin_verify_requested_at timestamptz;
alter table public.orders add column if not exists customer_live_lat double precision;
alter table public.orders add column if not exists customer_live_lng double precision;
alter table public.orders add column if not exists customer_live_updated_at timestamptz;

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
    'customer',
    'none',
    v_is_unnes
  )
  on conflict (id) do update set
    email = excluded.email,
    avatar_url = case when excluded.avatar_url <> '' then excluded.avatar_url else public.profiles.avatar_url end,
    is_unnes_verified = public.profiles.is_unnes_verified or excluded.is_unnes_verified,
    updated_at = now();
  return new;
end;
$$;

-- Aktivasi driver mandiri wajib sudah punya QRIS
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

-- 3. Tabel Pengumuman / Info Kampus dari Admin
create table if not exists public.announcements (
  id text primary key,
  title text not null,
  body text not null default '',
  tone text not null default 'info' check (tone in ('info', 'promo', 'alert')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.announcements enable row level security;

drop policy if exists "announcements_read_all" on public.announcements;
create policy "announcements_read_all" on public.announcements for select using (true);

drop policy if exists "announcements_admin_all" on public.announcements;
create policy "announcements_admin_all" on public.announcements for all using (public.is_admin()) with check (public.is_admin());

-- 4. RPC publik aman (tanpa email, no HP, atau data pribadi) untuk Lobby
create or replace function public.get_lobby_snapshot()
returns jsonb
language sql
security definer stable set search_path = public
as $$
  select jsonb_build_object(
    'drivers', coalesce((
      select jsonb_agg(row_to_json(d))
      from (
        select
          p.id,
          p.full_name,
          p.avatar_url,
          p.vehicle_info,
          p.is_online,
          p.rating_avg,
          p.rating_count,
          p.is_unnes_verified,
          p.is_admin_recommended,
          (
            select count(*)::int
            from public.orders o
            where o.driver_id = p.id and o.status = 'completed'
          ) as completed_count
        from public.profiles p
        where p.driver_status = 'approved' and p.role <> 'admin'
        order by p.is_online desc, p.is_admin_recommended desc, p.rating_avg desc
        limit 12
      ) d
    ), '[]'::jsonb),
    'recent_orders', coalesce((
      select jsonb_agg(row_to_json(o))
      from (
        select
          id,
          service_type,
          pickup_detail,
          dropoff_detail,
          status,
          distance_km,
          created_at
        from public.orders
        where status <> 'cancelled'
        order by created_at desc
        limit 8
      ) o
    ), '[]'::jsonb),
    'announcements', coalesce((
      select jsonb_agg(row_to_json(a))
      from (
        select id, title, body, tone, created_at
        from public.announcements
        where active = true
        order by created_at desc
        limit 5
      ) a
    ), '[]'::jsonb)
  );
$$;

grant execute on function public.get_lobby_snapshot() to anon, authenticated;
