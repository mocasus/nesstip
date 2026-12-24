-- =========================================================================
-- Nesstip — Migrasi v10: Sistem Laporan Driver / Customer Bermasalah
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

create table if not exists public.order_reports (
  id text primary key,
  order_id text references public.orders(id) on delete set null,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reporter_name text not null default '',
  reported_user_id uuid references public.profiles(id) on delete set null,
  reported_name text not null default '',
  reported_role text not null default '',
  reason text not null check (char_length(reason) between 2 and 80),
  details text not null default '' check (char_length(details) <= 800),
  status text not null default 'open' check (status in ('open', 'reviewed', 'resolved', 'dismissed')),
  admin_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists order_reports_status_idx on public.order_reports (status, created_at desc);
create index if not exists order_reports_reported_idx on public.order_reports (reported_user_id);

alter table public.order_reports enable row level security;

drop policy if exists "order_reports_read_own_or_admin" on public.order_reports;
create policy "order_reports_read_own_or_admin" on public.order_reports for select using (
  auth.uid() = reporter_id or public.is_admin()
);

drop policy if exists "order_reports_insert_self" on public.order_reports;
create policy "order_reports_insert_self" on public.order_reports for insert with check (
  auth.uid() is not null
  and auth.uid() = reporter_id
  and reporter_id is distinct from reported_user_id
);

drop policy if exists "order_reports_admin_update" on public.order_reports;
create policy "order_reports_admin_update" on public.order_reports for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "order_reports_admin_delete" on public.order_reports;
create policy "order_reports_admin_delete" on public.order_reports for delete
  using (public.is_admin());
