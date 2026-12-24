-- =========================================================================
-- Nesstip — Migrasi v12: Sanksi & Cooldown Batal karena Harga Tidak Cocok
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

alter table public.profiles add column if not exists cancel_penalty_count integer not null default 0;
alter table public.profiles add column if not exists cancel_cooldown_until timestamptz;

alter table public.orders add column if not exists cancel_reason text not null default '';
alter table public.orders add column if not exists cancelled_by text not null default '';

-- Izinkan driver yang SEDANG memegang order melepas order kembali ke 'open' (driver_id = null)
-- saat terjadi pembatalan karena harga tidak cocok, sambil tetap memblokir driver lain menimpa order!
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

  -- Izinkan driver pemegang order melepas order kembali ke 'open' (driver_id -> null)
  if old.driver_id is not null
     and new.driver_id is null
     and new.status = 'open'
     and auth.uid() = old.driver_id
     and old.status in ('accepted', 'heading', 'in_progress') then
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
