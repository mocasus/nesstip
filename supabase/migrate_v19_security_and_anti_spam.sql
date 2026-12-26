-- =========================================================================
-- Nesstip — Migrasi v19: Audit Keamanan, Anti-Spam Order/Batal (Hemat Resend),
-- Fix Regresi Lepas Order Driver v12, & Proteksi Storage/Cooldown
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. Kolom dedupe notifikasi agar 1 order hanya bisa memicu /api/notify-order SEKALI
alter table public.orders add column if not exists notified_at timestamptz;

-- 2. Pastikan non-admin tidak bisa menghapus/mengurangi sanksi cooldown & penalty count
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

    -- Anti-bypass cooldown batal: user tidak boleh mengecilkan/menghapus jeda sendiri
    if old.cancel_cooldown_until is not null then
      if new.cancel_cooldown_until is null or new.cancel_cooldown_until < old.cancel_cooldown_until then
        new.cancel_cooldown_until := old.cancel_cooldown_until;
      end if;
    end if;
    if coalesce(new.cancel_penalty_count, 0) < coalesce(old.cancel_penalty_count, 0) then
      new.cancel_penalty_count := old.cancel_penalty_count;
    end if;

    if old.role <> 'admin' and new.role = 'admin' then
      new.role := old.role;
    end if;

    if new.driver_status = 'approved' and old.driver_status <> 'approved' then
      if not public.is_valid_wa_phone(new.phone) then
        raise exception 'Wajib mengisi nomor WhatsApp aktif terlebih dahulu untuk mengaktifkan mode driver.';
      end if;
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

-- 3. Trigger Anti-Spam Buat Order (lindungi kuota Resend & WA dari loop buat-batal-buat)
create or replace function public.enforce_order_anti_spam()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_prof public.profiles%rowtype;
  v_active_count integer := 0;
  v_last_created timestamptz;
  v_cancel_1h integer := 0;
  v_cancel_24h integer := 0;
begin
  -- Izinkan seed / service role & admin
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;

  select * into v_prof from public.profiles where id = new.customer_id;

  -- Tolak akun disuspend / dibanned
  if v_prof.suspended_until is not null and v_prof.suspended_until > now() then
    raise exception 'Akunmu sedang disuspend sementara dan tidak bisa membuat pesanan.';
  end if;

  -- Tolak jika masih dalam cooldown batal
  if v_prof.cancel_cooldown_until is not null and v_prof.cancel_cooldown_until > now() then
    raise exception 'Kamu masih dalam jeda pembatalan. Tunggu sampai % sebelum memesan lagi.',
      to_char(v_prof.cancel_cooldown_until at time zone 'Asia/Jakarta', 'HH24:MI WIB');
  end if;

  -- Maksimal 2 pesanan aktif bersamaan per pemesan
  select count(*)::integer into v_active_count
  from public.orders
  where customer_id = new.customer_id
    and status in ('open', 'accepted', 'heading', 'in_progress');
  if v_active_count >= 2 then
    raise exception 'Kamu masih punya % pesanan aktif. Selesaikan dulu sebelum membuat pesanan baru.', v_active_count;
  end if;

  -- Jeda minimum 90 detik antar pembuatan pesanan
  select max(created_at) into v_last_created
  from public.orders
  where customer_id = new.customer_id;
  if v_last_created is not null and now() - v_last_created < interval '90 seconds' then
    raise exception 'Tunggu sebentar (minimal 90 detik) sebelum membuat pesanan baru.';
  end if;

  -- Sanksi progresif bila sering batalin order (lindungi driver & kuota email Resend)
  select
    count(*) filter (where updated_at >= now() - interval '1 hour')::integer,
    count(*)::integer
  into v_cancel_1h, v_cancel_24h
  from public.orders
  where customer_id = new.customer_id
    and status = 'cancelled'
    and coalesce(cancelled_by, 'customer') <> 'system'
    and updated_at >= now() - interval '24 hours';

  if v_cancel_24h >= 5 then
    raise exception 'Terlalu banyak pembatalan dalam 24 jam (% kali). Coba pesan lagi nanti atau hubungi CS.', v_cancel_24h;
  elsif v_cancel_1h >= 3 then
    raise exception 'Terlalu banyak pembatalan dalam 1 jam (% kali). Tunggu sebentar sebelum memesan lagi.', v_cancel_1h;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_order_anti_spam on public.orders;
create trigger trg_enforce_order_anti_spam
  before insert on public.orders
  for each row execute procedure public.enforce_order_anti_spam();

-- 4. Perbarui protect_order_transitions:
--    - Gabungkan aturan v16 (wajib WA driver) + v12 (driver boleh lepas order ke 'open')
--    - Tambahkan batas minimum 60 detik sebelum customer boleh membatalkan order 'open'
create or replace function public.protect_order_transitions()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_driver_phone text;
begin
  -- Tolak ambil pesanan sendiri
  if new.driver_id is not null and new.customer_id is not null and new.driver_id = new.customer_id then
    raise exception 'Tidak dapat mengambil pesanan sendiri.';
  end if;

  -- Wajib No. WA valid sebelum mengambil order (termasuk admin yang mengambil order)
  if auth.uid() is not null and old.driver_id is null and new.driver_id is not null then
    select phone into v_driver_phone from public.profiles where id = new.driver_id;
    if not public.is_valid_wa_phone(v_driver_phone) then
      raise exception 'Wajib mengisi nomor WhatsApp aktif di profil terlebih dahulu sebelum mengambil order.';
    end if;
  end if;

  -- Admin bebas moderasi penuh
  if auth.uid() is not null and public.is_admin() then
    return new;
  end if;

  -- Restore v12: Izinkan driver pemegang order melepas order kembali ke 'open' (harga tidak cocok)
  if old.driver_id is not null
     and new.driver_id is null
     and new.status = 'open'
     and auth.uid() = old.driver_id
     and old.status in ('accepted', 'heading', 'in_progress') then
    return new;
  end if;

  -- Cegah batal instan (< 60 detik) pada order 'open' via API langsung
  if old.status = 'open'
     and new.status = 'cancelled'
     and auth.uid() = old.customer_id
     and now() - old.created_at < interval '60 seconds' then
    raise exception 'Tunggu minimal 1 menit setelah order dibuat sebelum membatalkan.';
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

  -- Cegah non-admin mereset kolom notified_at untuk memicu ulang email Resend
  if old.notified_at is not null and new.notified_at is distinct from old.notified_at then
    new.notified_at := old.notified_at;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_protect_order_transitions on public.orders;
create trigger trg_protect_order_transitions
  before update on public.orders
  for each row execute procedure public.protect_order_transitions();

-- 4b. Terapkan cooldown otomatis pada transaksi batal yang SUDAH berhasil (committed)
create or replace function public.apply_progressive_cancel_cooldown()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_cancel_1h integer := 0;
  v_cancel_24h integer := 0;
  v_cooldown timestamptz;
begin
  if new.status <> 'cancelled' or old.status = 'cancelled' then
    return new;
  end if;
  if coalesce(new.cancelled_by, 'customer') = 'system' or new.customer_id is null then
    return new;
  end if;
  if auth.uid() is not null and public.is_admin() then
    return new;
  end if;

  select
    count(*) filter (where updated_at >= now() - interval '1 hour')::integer,
    count(*)::integer
  into v_cancel_1h, v_cancel_24h
  from public.orders
  where customer_id = new.customer_id
    and status = 'cancelled'
    and coalesce(cancelled_by, 'customer') <> 'system'
    and updated_at >= now() - interval '24 hours';

  if v_cancel_24h >= 5 then
    v_cooldown := now() + interval '2 hours';
  elsif v_cancel_1h >= 3 then
    v_cooldown := now() + interval '15 minutes';
  elsif v_cancel_1h >= 2 then
    v_cooldown := now() + interval '5 minutes';
  else
    return new;
  end if;

  update public.profiles
  set
    cancel_cooldown_until = greatest(coalesce(cancel_cooldown_until, now()), v_cooldown),
    cancel_penalty_count = coalesce(cancel_penalty_count, 0) + 1
  where id = new.customer_id;

  return new;
end;
$$;

drop trigger if exists trg_apply_progressive_cancel_cooldown on public.orders;
create trigger trg_apply_progressive_cancel_cooldown
  after update of status on public.orders
  for each row execute procedure public.apply_progressive_cancel_cooldown();

-- 5. Perketat izin UPDATE file di storage bucket publik (hanya pemilik file atau admin)
drop policy if exists "payment_proofs_update" on storage.objects;
create policy "payment_proofs_update" on storage.objects for update using (
  bucket_id in ('payment-proofs', 'driver-qris') and (owner = auth.uid() or public.is_admin())
);

drop policy if exists "jastip_receipts_update" on storage.objects;
create policy "jastip_receipts_update" on storage.objects for update using (
  bucket_id = 'jastip-receipts' and (owner = auth.uid() or public.is_admin())
);
