-- =========================================================================
-- Nesstip — Migrasi v15: Web Push Subscriptions (PWA) & Alamat Tersimpan
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. Alamat Tersimpan (1-tap Kos / Kampus / Warung Favorit)
create table if not exists public.saved_places (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null,
  address text not null,
  area text not null default '',
  lat double precision,
  lng double precision,
  kind text not null default 'other' check (kind in ('home', 'campus', 'food', 'other')),
  created_at timestamptz not null default now()
);

create index if not exists idx_saved_places_user_id on public.saved_places (user_id, created_at desc);

alter table public.saved_places enable row level security;

drop policy if exists "saved_places_select_own" on public.saved_places;
create policy "saved_places_select_own" on public.saved_places
  for select using (auth.uid() = user_id);

drop policy if exists "saved_places_insert_own" on public.saved_places;
create policy "saved_places_insert_own" on public.saved_places
  for insert with check (auth.uid() = user_id);

drop policy if exists "saved_places_update_own" on public.saved_places;
create policy "saved_places_update_own" on public.saved_places
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "saved_places_delete_own" on public.saved_places;
create policy "saved_places_delete_own" on public.saved_places
  for delete using (auth.uid() = user_id);

-- 2. Langganan Notifikasi Push PWA (Web Push VAPID)
create table if not exists public.push_subscriptions (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_push_subs_user_id on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "push_subs_select_own" on public.push_subscriptions;
create policy "push_subs_select_own" on public.push_subscriptions
  for select using (auth.uid() = user_id);

drop policy if exists "push_subs_insert_own" on public.push_subscriptions;
create policy "push_subs_insert_own" on public.push_subscriptions
  for insert with check (auth.uid() = user_id);

drop policy if exists "push_subs_update_own" on public.push_subscriptions;
create policy "push_subs_update_own" on public.push_subscriptions
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "push_subs_delete_own" on public.push_subscriptions;
create policy "push_subs_delete_own" on public.push_subscriptions
  for delete using (auth.uid() = user_id);
