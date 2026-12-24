-- =========================================================================
-- Nesstip — Migrasi v7: Sistem Menfess Anonim + Pengaturan Saluran WA
-- Demi keselamatan mahasiswa, tabel menfess TIDAK menyimpan sender_id/email.
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. Tabel Menfess 100% Anonim
create table if not exists public.menfess (
  id text primary key,
  category text not null default 'Curhat' check (category in ('Curhat', 'Tanya', 'Cari', 'Info/Jastip', 'Crush', 'Random')),
  trigger_tag text not null default 'unnes!',
  body text not null check (char_length(body) between 5 and 500),
  image_url text not null default '',
  likes_count integer not null default 0,
  status text not null default 'approved' check (status in ('pending', 'approved', 'hidden')),
  created_at timestamptz not null default now()
);

create index if not exists menfess_status_created_idx on public.menfess (status, created_at desc);

alter table public.menfess enable row level security;

-- Publik hanya bisa membaca menfess yang disetujui; admin bisa baca semua
drop policy if exists "menfess_read_public" on public.menfess;
create policy "menfess_read_public" on public.menfess for select using (
  status = 'approved' or public.is_admin()
);

-- Siapa pun (anon maupun login) boleh mengirim menfess anonim
drop policy if exists "menfess_insert_anon" on public.menfess;
create policy "menfess_insert_anon" on public.menfess for insert with check (
  status in ('approved', 'pending') and char_length(body) between 5 and 500
);

-- Hanya admin yang bisa moderasi (edit status / hapus)
drop policy if exists "menfess_admin_update" on public.menfess;
create policy "menfess_admin_update" on public.menfess for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "menfess_admin_delete" on public.menfess;
create policy "menfess_admin_delete" on public.menfess for delete using (public.is_admin());

-- RPC like aman tanpa perlu login & tanpa membuka update table ke publik
create or replace function public.increment_menfess_like(post_id text)
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  v_likes integer;
begin
  update public.menfess
  set likes_count = likes_count + 1
  where id = post_id and status = 'approved'
  returning likes_count into v_likes;
  return coalesce(v_likes, 0);
end;
$$;

grant execute on function public.increment_menfess_like(text) to anon, authenticated;

-- 2. Pengaturan publik ringan (link Saluran WA Menfess)
create table if not exists public.app_settings (
  key text primary key,
  value text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;

drop policy if exists "app_settings_read_all" on public.app_settings;
create policy "app_settings_read_all" on public.app_settings for select using (true);

drop policy if exists "app_settings_admin_all" on public.app_settings;
create policy "app_settings_admin_all" on public.app_settings for all using (public.is_admin()) with check (public.is_admin());

insert into public.app_settings (key, value)
values ('wa_channel_url', '')
on conflict (key) do nothing;

-- 3. Storage bucket gambar menfess (auto-compressed WebP)
insert into storage.buckets (id, name, public)
values ('menfess-images', 'menfess-images', true)
on conflict (id) do update set public = true;

drop policy if exists "menfess_images_read" on storage.objects;
create policy "menfess_images_read" on storage.objects for select using (bucket_id = 'menfess-images');

drop policy if exists "menfess_images_insert" on storage.objects;
create policy "menfess_images_insert" on storage.objects for insert with check (bucket_id = 'menfess-images');

-- 4. Balasan Menfess 100% Anonim (untuk link "Balas anonim" dari Saluran WA)
create table if not exists public.menfess_replies (
  id text primary key,
  menfess_id text not null references public.menfess(id) on delete cascade,
  body text not null check (char_length(body) between 2 and 350),
  created_at timestamptz not null default now()
);

create index if not exists menfess_replies_post_idx on public.menfess_replies (menfess_id, created_at asc);

alter table public.menfess_replies enable row level security;

drop policy if exists "menfess_replies_read_all" on public.menfess_replies;
create policy "menfess_replies_read_all" on public.menfess_replies for select using (
  exists (
    select 1 from public.menfess m
    where m.id = menfess_id and (m.status = 'approved' or public.is_admin())
  )
);

drop policy if exists "menfess_replies_insert_anon" on public.menfess_replies;
create policy "menfess_replies_insert_anon" on public.menfess_replies for insert with check (
  char_length(body) between 2 and 350 and exists (
    select 1 from public.menfess m where m.id = menfess_id and m.status = 'approved'
  )
);

drop policy if exists "menfess_replies_admin_delete" on public.menfess_replies;
create policy "menfess_replies_admin_delete" on public.menfess_replies for delete using (public.is_admin());

-- 5. Realtime menfess & balasan
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'menfess') then
    alter publication supabase_realtime add table public.menfess;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'menfess_replies') then
    alter publication supabase_realtime add table public.menfess_replies;
  end if;
end $$;
