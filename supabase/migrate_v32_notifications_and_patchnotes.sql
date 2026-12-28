-- =========================================================================
-- Nesstip — Migrasi v32: Notifikasi In-App, Patch Notes & Opt-out Reminder
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

-- Pastikan kolom pelacak & opt-out reminder ada (idempotent jika v31 belum dijalankan)
alter table public.profiles add column if not exists reminder_email_sent_at timestamptz;
alter table public.profiles add column if not exists reminder_wa_sent_at timestamptz;
alter table public.profiles add column if not exists reminder_opt_out boolean not null default false;

-- 1. Tabel Notifikasi In-App (user_id NULL = broadcast untuk semua pengguna)
create table if not exists public.notifications (
  id text primary key,
  user_id uuid references public.profiles(id) on delete cascade,
  category text not null default 'info' check (category in ('info', 'update', 'promo', 'order', 'alert')),
  title text not null,
  body text not null default '',
  link_tab text not null default '',
  link_url text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_created_idx on public.notifications (created_at desc);

-- 2. Tabel Status Baca Notifikasi (sinkron lintas HP & laptop)
create table if not exists public.notification_reads (
  user_id uuid not null references public.profiles(id) on delete cascade,
  notification_id text not null references public.notifications(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (user_id, notification_id)
);

-- 3. Tabel Patch Notes / Changelog (Fixing, Adjust, Remove, New, Security)
create table if not exists public.patch_notes (
  id text primary key,
  version text not null,
  title text not null,
  summary text not null default '',
  items jsonb not null default '[]'::jsonb,
  published boolean not null default true,
  released_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists patch_notes_released_idx on public.patch_notes (published, released_at desc);

-- 4. Row Level Security (RLS)
alter table public.notifications enable row level security;
alter table public.notification_reads enable row level security;
alter table public.patch_notes enable row level security;

drop policy if exists "notifications_read_own_or_global" on public.notifications;
create policy "notifications_read_own_or_global" on public.notifications
  for select using (
    auth.uid() is not null and (
      user_id is null or user_id = auth.uid() or public.is_admin()
    )
  );

drop policy if exists "notifications_admin_insert" on public.notifications;
create policy "notifications_admin_insert" on public.notifications
  for insert with check (public.is_admin());

drop policy if exists "notifications_admin_delete" on public.notifications;
create policy "notifications_admin_delete" on public.notifications
  for delete using (public.is_admin());

drop policy if exists "notification_reads_self_all" on public.notification_reads;
create policy "notification_reads_self_all" on public.notification_reads
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "patch_notes_read_public" on public.patch_notes;
create policy "patch_notes_read_public" on public.patch_notes
  for select using (published = true or public.is_admin());

drop policy if exists "patch_notes_admin_insert" on public.patch_notes;
create policy "patch_notes_admin_insert" on public.patch_notes
  for insert with check (public.is_admin());

drop policy if exists "patch_notes_admin_update" on public.patch_notes;
create policy "patch_notes_admin_update" on public.patch_notes
  for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "patch_notes_admin_delete" on public.patch_notes;
create policy "patch_notes_admin_delete" on public.patch_notes
  for delete using (public.is_admin());

-- 5. Realtime publication
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'patch_notes') then
    alter publication supabase_realtime add table public.patch_notes;
  end if;
end $$;

-- 6. Seed Patch Note perdana (hanya info fitur publik/pengguna, tanpa detail internal admin)
insert into public.patch_notes (id, version, title, summary, items, published, released_at)
values (
  'pn_v3_2_0',
  'v3.2.0',
  'Notifikasi In-App, Patch Notes & Pengalaman Lebih Cepat',
  'Pembaruan fitur untuk kenyamanan pemesanan, transparansi pembaruan, dan keamanan transaksi di Nesstip.',
  '[
    {"type":"new","text":"Pusat Notifikasi dalam web (ikon lonceng) sinkron lintas perangkat dengan penanda belum dibaca."},
    {"type":"new","text":"Halaman Patch Notes resmi lengkap dengan kategori New, Fixing, Adjust, Remove, dan Security."},
    {"type":"fixing","text":"Tautan berhenti langganan pengingat email/WA & opsi di Profil kini langsung menonaktifkan reminder."},
    {"type":"fixing","text":"QRIS Jastip dikunci sampai driver mengisi total belanja atau mengunggah struk."},
    {"type":"adjust","text":"Beranda otomatis mengutamakan driver yang sedang online dan menggantikan yang offline."},
    {"type":"adjust","text":"Tampilan memuat aplikasi lebih bersih, ringan, dan tanpa gangguan."},
    {"type":"adjust","text":"Install aplikasi (PWA) kini mendukung tombol Tambahkan 1-klik di browser yang mendukung."}
  ]'::jsonb,
  true,
  now()
)
on conflict (id) do update set
  title = excluded.title,
  summary = excluded.summary,
  items = excluded.items,
  updated_at = now();

insert into public.notifications (id, user_id, category, title, body, link_tab)
values (
  'ntf_welcome_v32',
  null,
  'update',
  'Update Nesstip v3.2.0 telah hadir!',
  'Kini ada pusat notifikasi dalam web, daftar Patch Notes, beranda driver online otomatis, dan install aplikasi lebih praktis.',
  'patch_notes'
)
on conflict (id) do update set
  title = excluded.title,
  body = excluded.body;
