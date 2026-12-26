-- =========================================================================
-- Nesstip — Migrasi v16: Wajib Nomor WhatsApp Sebelum Pesan / Jadi Driver
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. Helper validasi nomor WhatsApp Indonesia (menerima 08..., 628..., +62 8..., 8...)
create or replace function public.is_valid_wa_phone(p text)
returns boolean
language sql
immutable
as $$
  select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') ~ '^(62|0)?8[0-9]{8,12}$';
$$;

-- 2. Wajib No. WA valid sebelum membuat pesanan baru (berlaku untuk semua user)
create or replace function public.enforce_customer_wa_phone()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_phone text;
begin
  -- Izinkan seed/service role tanpa auth.uid()
  if auth.uid() is null then
    return new;
  end if;

  select phone into v_phone from public.profiles where id = new.customer_id;
  if not public.is_valid_wa_phone(v_phone) then
    raise exception 'Wajib mengisi nomor WhatsApp aktif di profil terlebih dahulu sebelum memesan.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_customer_wa_phone on public.orders;
create trigger trg_enforce_customer_wa_phone
  before insert on public.orders
  for each row execute procedure public.enforce_customer_wa_phone();

-- 3. Perbarui protect_order_transitions: wajib No. WA valid saat driver mengambil order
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

  -- Wajib No. WA valid sebelum mengambil order (berlaku termasuk admin yang mengambil order)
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

-- 4. Perbarui protect_profile_privileges: wajib No. WA valid + QRIS saat mengaktifkan driver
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
