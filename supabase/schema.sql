-- =========================================================================
-- Nesstip (Anjem & Jastip UNNES) — Supabase Schema
-- Jalankan sekali di SQL Editor Supabase
-- =========================================================================

-- 1. Profiles (terhubung otomatis dengan Google OAuth auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  full_name text not null default 'Mahasiswa UNNES',
  avatar_url text not null default '',
  phone text not null default '',
  role text not null default 'customer' check (role in ('customer', 'driver', 'admin')),
  driver_status text not null default 'none' check (driver_status in ('none', 'pending', 'approved', 'rejected')),
  vehicle_info text not null default '',
  bio text not null default '',
  qris_url text not null default '',
  is_online boolean not null default true,
  rating_avg real not null default 5.0,
  rating_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Auto-create profile saat user login Google pertama kali
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(coalesce(new.email, 'user'), '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture', '')
  )
  on conflict (id) do update set
    email = excluded.email,
    avatar_url = case when excluded.avatar_url <> '' then excluded.avatar_url else public.profiles.avatar_url end,
    updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Zona & Tarif Estimasi UNNES
create table if not exists public.zones (
  id text primary key,
  name text not null,
  area_group text not null default 'Sekaran',
  base_fare integer not null default 5000,
  jastip_fee integer not null default 6000,
  sort_order integer not null default 0,
  active boolean not null default true
);

insert into public.zones (id, name, area_group, base_fare, jastip_fee, sort_order) values
  ('kampus', 'Kampus UNNES (Fakultas / Rektorat)', 'Inti', 7000, 6000, 1),
  ('sekaran', 'Sekaran / Gang Mangga / Gang Pisang', 'Sekaran', 7000, 6000, 2),
  ('banaran', 'Banaran / Gang Pete / Gang Waru', 'Sekaran', 7000, 6000, 3),
  ('patemon', 'Patemon / Gang Kedungmundu', 'Gunungpati', 7000, 7000, 4),
  ('kalisegoro', 'Kalisegoro / Ngijo', 'Gunungpati', 8000, 9000, 5),
  ('nowosari', 'Nowosari / Sukorejo / Sampangan', 'Sekitar', 10000, 11000, 6),
  ('ungaran', 'Gunungpati Kota / Ungaran', 'Luar', 14000, 15000, 7),
  ('tembalang', 'Tembalang / Banyumanik / Simpang Lima', 'Luar', 18000, 18000, 8)
on conflict (id) do nothing;

-- 3. Orders (Anjem & Jastip)
create table if not exists public.orders (
  id text primary key,
  customer_id uuid references public.profiles(id) on delete set null,
  customer_name text not null,
  customer_avatar text not null default '',
  driver_id uuid references public.profiles(id) on delete set null,
  driver_name text not null default '',
  driver_qris_url text not null default '',
  service_type text not null check (service_type in ('anjem', 'jastip')),
  pickup_zone text not null,
  pickup_detail text not null default '',
  dropoff_zone text not null,
  dropoff_detail text not null default '',
  item_notes text not null default '',
  service_fee integer not null default 5000,
  item_budget integer not null default 0,
  total_price integer not null default 5000,
  payment_method text not null default 'qris' check (payment_method in ('qris', 'cod')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'pending_verification', 'paid', 'rejected')),
  payment_proof_url text not null default '',
  status text not null default 'open' check (status in ('open', 'accepted', 'heading', 'in_progress', 'completed', 'cancelled')),
  rating integer,
  review text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists orders_status_idx on public.orders (status, created_at desc);
create index if not exists orders_customer_idx on public.orders (customer_id, created_at desc);
create index if not exists orders_driver_idx on public.orders (driver_id, created_at desc);

-- 4. Chat Internal Real-Time per Order
create table if not exists public.order_messages (
  id text primary key,
  order_id text not null references public.orders(id) on delete cascade,
  sender_id uuid references public.profiles(id) on delete set null,
  sender_name text not null,
  sender_role text not null default 'customer',
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists order_messages_order_idx on public.order_messages (order_id, created_at asc);

-- Helper: cek apakah user adalah admin
create or replace function public.is_admin()
returns boolean
language sql
security definer stable set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$$;

-- Helper: cek apakah user adalah driver/jastiper terverifikasi
create or replace function public.is_approved_driver()
returns boolean
language sql
security definer stable set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and (driver_status = 'approved' or role = 'admin')
  );
$$;

-- 5. Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.zones enable row level security;
alter table public.orders enable row level security;
alter table public.order_messages enable row level security;

-- Profiles
drop policy if exists "profiles_read_auth" on public.profiles;
create policy "profiles_read_auth" on public.profiles for select using (auth.uid() is not null);

drop policy if exists "profiles_insert_self" on public.profiles;
create policy "profiles_insert_self" on public.profiles for insert with check (auth.uid() = id);

drop policy if exists "profiles_update_self_or_admin" on public.profiles;
create policy "profiles_update_self_or_admin" on public.profiles for update using (auth.uid() = id or public.is_admin());

-- Zones (public read, admin write)
drop policy if exists "zones_read_all" on public.zones;
create policy "zones_read_all" on public.zones for select using (true);

drop policy if exists "zones_admin_all" on public.zones;
create policy "zones_admin_all" on public.zones for all using (public.is_admin()) with check (public.is_admin());

-- Orders
drop policy if exists "orders_read_relevant" on public.orders;
create policy "orders_read_relevant" on public.orders for select using (
  auth.uid() is not null and (
    customer_id = auth.uid()
    or driver_id = auth.uid()
    or (status = 'open' and public.is_approved_driver())
    or public.is_admin()
  )
);

drop policy if exists "orders_insert_customer" on public.orders;
create policy "orders_insert_customer" on public.orders for insert with check (
  auth.uid() = customer_id
);

drop policy if exists "orders_update_parties" on public.orders;
create policy "orders_update_parties" on public.orders for update using (
  customer_id = auth.uid()
  or driver_id = auth.uid()
  or (status = 'open' and public.is_approved_driver())
  or public.is_admin()
);

-- Order Messages (hanya pihak di order tsb atau admin)
drop policy if exists "messages_read_parties" on public.order_messages;
create policy "messages_read_parties" on public.order_messages for select using (
  exists (
    select 1 from public.orders o
    where o.id = order_id and (o.customer_id = auth.uid() or o.driver_id = auth.uid() or public.is_admin())
  )
);

drop policy if exists "messages_insert_parties" on public.order_messages;
create policy "messages_insert_parties" on public.order_messages for insert with check (
  sender_id = auth.uid() and exists (
    select 1 from public.orders o
    where o.id = order_id and (o.customer_id = auth.uid() or o.driver_id = auth.uid() or public.is_admin())
  )
);

-- 6. Storage Buckets (bukti transfer QRIS & foto QRIS driver)
insert into storage.buckets (id, name, public)
values ('payment-proofs', 'payment-proofs', true)
on conflict (id) do update set public = true;

insert into storage.buckets (id, name, public)
values ('driver-qris', 'driver-qris', true)
on conflict (id) do update set public = true;

drop policy if exists "payment_proofs_read" on storage.objects;
create policy "payment_proofs_read" on storage.objects for select using (bucket_id in ('payment-proofs', 'driver-qris'));

drop policy if exists "payment_proofs_write" on storage.objects;
create policy "payment_proofs_write" on storage.objects for insert with check (
  bucket_id in ('payment-proofs', 'driver-qris') and auth.uid() is not null
);

drop policy if exists "payment_proofs_update" on storage.objects;
create policy "payment_proofs_update" on storage.objects for update using (
  bucket_id in ('payment-proofs', 'driver-qris') and auth.uid() is not null
);

-- 7. Realtime publication
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders') then
    alter publication supabase_realtime add table public.orders;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'order_messages') then
    alter publication supabase_realtime add table public.order_messages;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'profiles') then
    alter publication supabase_realtime add table public.profiles;
  end if;
end $$;

-- Migrasi v2: Koordinat peta Leaflet & payload QRIS Dinamis EMVCo
alter table public.profiles add column if not exists qris_payload text not null default '';
alter table public.orders add column if not exists driver_qris_payload text not null default '';
alter table public.orders add column if not exists pickup_lat double precision;
alter table public.orders add column if not exists pickup_lng double precision;
alter table public.orders add column if not exists dropoff_lat double precision;
alter table public.orders add column if not exists dropoff_lng double precision;
alter table public.orders add column if not exists distance_km real not null default 0;

-- Migrasi v3: Auto-verifikasi driver email UNNES (2-tier badge)
-- Tier 1: is_unnes_verified (otomatis untuk @students.unnes.ac.id / @mail.unnes.ac.id / @unnes.ac.id)
-- Tier 2: is_admin_recommended (diberikan khusus oleh Admin)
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

-- Update auto-create profile trigger: email resmi UNNES langsung jadi driver Terverifikasi UNNES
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

-- Lindungi privilege agar user biasa tidak bisa mengangkat diri jadi Admin / Rekomendasi Admin / UNNES Verified palsu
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

-- Backfill akun UNNES lama yang sudah terdaftar
update public.profiles
set
  is_unnes_verified = true,
  role = case when role = 'customer' then 'driver' else role end,
  driver_status = case when driver_status in ('none', 'pending') then 'approved' else driver_status end
where public.is_unnes_email(email);

-- Update acuan tarif zona (Anjem mulai Rp 7.000, Jastip mulai Rp 6.000, Patemon Rp 7.000)
update public.zones set base_fare = 7000, jastip_fee = 6000 where id in ('kampus', 'sekaran', 'banaran');
update public.zones set base_fare = 7000, jastip_fee = 7000 where id = 'patemon';

-- Migrasi v4: Hitung ulang rating_avg & rating_count driver secara otomatis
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

-- Migrasi v5: Live GPS pemesan & pengajuan Rekomendasi Admin (KTM privat)
alter table public.orders add column if not exists customer_live_lat double precision;
alter table public.orders add column if not exists customer_live_lng double precision;
alter table public.orders add column if not exists customer_live_updated_at timestamptz;

alter table public.profiles add column if not exists admin_verify_status text not null default 'none';
alter table public.profiles add column if not exists admin_verify_note text not null default '';
alter table public.profiles add column if not exists admin_verify_doc_url text not null default '';
alter table public.profiles add column if not exists admin_verify_requested_at timestamptz;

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

-- =========================================================================
-- CARA JADIKAN DIRIMU ADMIN PERTAMA (jalankan setelah login Google sekali):
-- update public.profiles set role = 'admin', driver_status = 'approved'
-- where email = 'EMAIL_GOOGLE_KAMU@gmail.com';
-- =========================================================================
