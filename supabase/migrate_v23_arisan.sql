-- =========================================================================
-- Nesstip — Migrasi v23: Fitur Arisan Resmi Admin (QRIS Dinamis & Kocokan Fair)
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. Tabel Grup Arisan (hanya Admin yang boleh membuka & mengelola)
create table if not exists public.arisan_groups (
  id text primary key,
  title text not null,
  description text not null default '',
  amount integer not null check (amount >= 1000),
  frequency text not null default 'weekly' check (frequency in ('weekly', 'biweekly', 'monthly')),
  max_members integer not null default 10 check (max_members >= 2 and max_members <= 100),
  current_round integer not null default 1 check (current_round >= 1),
  qris_payload text not null default '',
  qris_url text not null default '',
  status text not null default 'open' check (status in ('open', 'running', 'completed')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists arisan_groups_status_idx on public.arisan_groups (status, created_at desc);

-- 2. Tabel Anggota Arisan
create table if not exists public.arisan_members (
  id text primary key,
  group_id text not null references public.arisan_groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  member_name text not null default 'Mahasiswa UNNES',
  member_avatar text not null default '',
  has_won boolean not null default false,
  won_round integer,
  won_at timestamptz,
  status text not null default 'active' check (status in ('active', 'removed')),
  joined_at timestamptz not null default now(),
  unique (group_id, user_id)
);

create index if not exists arisan_members_group_idx on public.arisan_members (group_id, joined_at asc);

-- 3. Tabel Pembayaran Iuran per Putaran
create table if not exists public.arisan_payments (
  id text primary key,
  group_id text not null references public.arisan_groups(id) on delete cascade,
  member_id text not null references public.arisan_members(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  round_number integer not null check (round_number >= 1),
  amount integer not null check (amount >= 0),
  proof_url text not null default '',
  status text not null default 'pending' check (status in ('unpaid', 'pending', 'paid', 'rejected')),
  verified_by uuid references public.profiles(id) on delete set null,
  verified_at timestamptz,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (group_id, member_id, round_number)
);

create index if not exists arisan_payments_group_round_idx on public.arisan_payments (group_id, round_number);

-- 4. Tabel Riwayat Kocokan Pemenang (terkunci 1 pemenang per putaran)
create table if not exists public.arisan_draws (
  id text primary key,
  group_id text not null references public.arisan_groups(id) on delete cascade,
  round_number integer not null check (round_number >= 1),
  winner_member_id text references public.arisan_members(id) on delete set null,
  winner_user_id uuid references public.profiles(id) on delete set null,
  winner_name text not null,
  pot_amount integer not null default 0,
  drawn_by uuid references public.profiles(id) on delete set null,
  drawn_at timestamptz not null default now(),
  unique (group_id, round_number)
);

create index if not exists arisan_draws_group_idx on public.arisan_draws (group_id, round_number desc);

-- 5. Trigger keamanan: non-admin tidak boleh menandai pembayaran iuran sendiri sebagai 'paid'
create or replace function public.protect_arisan_payment()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if auth.uid() is not null and public.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' and new.status = 'paid' then
    raise exception 'Hanya admin yang dapat mengonfirmasi lunas iuran arisan.';
  end if;
  if tg_op = 'UPDATE' and new.status = 'paid' and old.status is distinct from 'paid' then
    raise exception 'Hanya admin yang dapat mengonfirmasi lunas iuran arisan.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_arisan_payment on public.arisan_payments;
create trigger trg_protect_arisan_payment
  before insert or update on public.arisan_payments
  for each row execute procedure public.protect_arisan_payment();

-- 6. Row Level Security (RLS)
alter table public.arisan_groups enable row level security;
alter table public.arisan_members enable row level security;
alter table public.arisan_payments enable row level security;
alter table public.arisan_draws enable row level security;

-- arisan_groups
drop policy if exists "arisan_groups_read_auth" on public.arisan_groups;
create policy "arisan_groups_read_auth" on public.arisan_groups
  for select using (auth.uid() is not null);

drop policy if exists "arisan_groups_admin_insert" on public.arisan_groups;
create policy "arisan_groups_admin_insert" on public.arisan_groups
  for insert with check (public.is_admin());

drop policy if exists "arisan_groups_admin_update" on public.arisan_groups;
create policy "arisan_groups_admin_update" on public.arisan_groups
  for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "arisan_groups_admin_delete" on public.arisan_groups;
create policy "arisan_groups_admin_delete" on public.arisan_groups
  for delete using (public.is_admin());

-- arisan_members
drop policy if exists "arisan_members_read_auth" on public.arisan_members;
create policy "arisan_members_read_auth" on public.arisan_members
  for select using (auth.uid() is not null);

drop policy if exists "arisan_members_insert_self_or_admin" on public.arisan_members;
create policy "arisan_members_insert_self_or_admin" on public.arisan_members
  for insert with check (
    public.is_admin()
    or (
      auth.uid() = user_id
      and exists (
        select 1 from public.arisan_groups g
        where g.id = group_id and g.status = 'open'
      )
    )
  );

drop policy if exists "arisan_members_admin_update" on public.arisan_members;
create policy "arisan_members_admin_update" on public.arisan_members
  for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "arisan_members_admin_delete" on public.arisan_members;
create policy "arisan_members_admin_delete" on public.arisan_members
  for delete using (public.is_admin());

-- arisan_payments (anggota hanya upload bukti miliknya sendiri; admin verifikasi lunas/tolak)
drop policy if exists "arisan_payments_read_auth" on public.arisan_payments;
create policy "arisan_payments_read_auth" on public.arisan_payments
  for select using (auth.uid() is not null);

drop policy if exists "arisan_payments_insert_self_or_admin" on public.arisan_payments;
create policy "arisan_payments_insert_self_or_admin" on public.arisan_payments
  for insert with check (
    public.is_admin() or (auth.uid() = user_id and status in ('unpaid', 'pending'))
  );

drop policy if exists "arisan_payments_update_self_or_admin" on public.arisan_payments;
create policy "arisan_payments_update_self_or_admin" on public.arisan_payments
  for update using (public.is_admin() or auth.uid() = user_id)
  with check (public.is_admin() or (auth.uid() = user_id and status in ('unpaid', 'pending')));

drop policy if exists "arisan_payments_admin_delete" on public.arisan_payments;
create policy "arisan_payments_admin_delete" on public.arisan_payments
  for delete using (public.is_admin());

-- arisan_draws (hasil kocokan hanya boleh dicatat Admin)
drop policy if exists "arisan_draws_read_auth" on public.arisan_draws;
create policy "arisan_draws_read_auth" on public.arisan_draws
  for select using (auth.uid() is not null);

drop policy if exists "arisan_draws_admin_insert" on public.arisan_draws;
create policy "arisan_draws_admin_insert" on public.arisan_draws
  for insert with check (public.is_admin());

drop policy if exists "arisan_draws_admin_delete" on public.arisan_draws;
create policy "arisan_draws_admin_delete" on public.arisan_draws
  for delete using (public.is_admin());

-- 7. Realtime publication
alter table public.arisan_groups replica identity full;
alter table public.arisan_members replica identity full;
alter table public.arisan_payments replica identity full;
alter table public.arisan_draws replica identity full;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'arisan_groups') then
    alter publication supabase_realtime add table public.arisan_groups;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'arisan_members') then
    alter publication supabase_realtime add table public.arisan_members;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'arisan_payments') then
    alter publication supabase_realtime add table public.arisan_payments;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'arisan_draws') then
    alter publication supabase_realtime add table public.arisan_draws;
  end if;
end $$;
