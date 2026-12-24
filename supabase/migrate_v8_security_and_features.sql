-- =========================================================================
-- Nesstip — Migrasi v8: Keamanan Anti-Double-Accept, Audit Admin,
-- Bucket Avatar Kustom, dan Pengaturan Bot WA
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. Bucket publik untuk foto profil / avatar kustom pengguna (opsional)
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do update set public = true;

drop policy if exists "avatars_public_read" on storage.objects;
create policy "avatars_public_read" on storage.objects for select using (bucket_id = 'avatars');

drop policy if exists "avatars_owner_insert" on storage.objects;
create policy "avatars_owner_insert" on storage.objects for insert with check (
  bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "avatars_owner_update" on storage.objects;
create policy "avatars_owner_update" on storage.objects for update using (
  bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "avatars_owner_delete" on storage.objects;
create policy "avatars_owner_delete" on storage.objects for delete using (
  bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
);

-- 2. Trigger anti-double-accept & proteksi transisi status/pembayaran orders
create or replace function public.protect_order_transitions()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  -- Tolak ambil pesanan sendiri
  if new.driver_id is not null and new.customer_id is not null and new.driver_id = new.customer_id then
    raise exception 'Tidak dapat mengambil pesanan sendiri.';
  end if;

  -- Admin bebas moderasi penuh
  if auth.uid() is not null and public.is_admin() then
    return new;
  end if;

  -- Anti double-accept: jika order sudah punya driver, driver lain tidak boleh menimpa
  if old.driver_id is not null and new.driver_id is distinct from old.driver_id then
    raise exception 'Pesanan ini sudah diambil oleh driver lain.';
  end if;

  -- Anti ambil order yang sudah dibatalkan / selesai
  if old.status in ('cancelled', 'completed') and new.driver_id is distinct from old.driver_id then
    raise exception 'Pesanan sudah ditutup dan tidak bisa diambil.';
  end if;

  -- Jika order sedang diklaim, status lama wajib masih 'open'
  if old.driver_id is null and new.driver_id is not null and old.status <> 'open' then
    raise exception 'Pesanan sudah tidak tersedia untuk diambil.';
  end if;

  -- Pemesan (bukan driver/admin) tidak boleh menandai pembayaran lunas sendiri
  if auth.uid() = old.customer_id and auth.uid() is distinct from old.driver_id then
    if new.payment_status = 'paid' and old.payment_status is distinct from 'paid' then
      raise exception 'Konfirmasi lunas hanya boleh dilakukan oleh driver atau admin.';
    end if;
    if new.driver_id is distinct from old.driver_id then
      raise exception 'Pemesan tidak boleh menetapkan driver secara manual.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_protect_order_transitions on public.orders;
create trigger trg_protect_order_transitions
  before update on public.orders
  for each row execute procedure public.protect_order_transitions();

-- 3. Perketat proteksi privilege profiles (kunci role, rating_avg, rating_count, badge admin)
create or replace function public.protect_profile_privileges()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  -- Izinkan trigger internal / service role (auth.uid() null) & admin
  if auth.uid() is not null and not public.is_admin() then
    new.is_admin_recommended := old.is_admin_recommended;
    new.is_unnes_verified := old.is_unnes_verified or public.is_unnes_email(old.email);
    new.rating_avg := old.rating_avg;
    new.rating_count := old.rating_count;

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

-- 4. Pastikan announcements hanya bisa diubah oleh admin
do $$
begin
  if exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'announcements') then
    execute 'alter table public.announcements enable row level security';
    execute 'drop policy if exists "announcements_read_all" on public.announcements';
    execute 'create policy "announcements_read_all" on public.announcements for select using (true)';
    execute 'drop policy if exists "announcements_admin_write" on public.announcements';
    execute 'create policy "announcements_admin_write" on public.announcements for all using (public.is_admin()) with check (public.is_admin())';
  end if;
end $$;

-- 5. Kunci default pengaturan bot WA di app_settings (semua hanya bisa ditulis admin/service_role)
insert into public.app_settings (key, value)
values
  ('wa_bot_number', ''),
  ('wa_bot_autopost', 'true'),
  ('wa_bot_status', 'offline'),
  ('wa_bot_last_seen', '')
on conflict (key) do nothing;
