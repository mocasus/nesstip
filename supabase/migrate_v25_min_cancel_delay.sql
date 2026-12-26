-- =========================================================================
-- Nesstip — Migrasi v25: Kunci Minimal 1 Menit 15 Detik (75 dtk) Sebelum Batal
-- Mencegah pemesan membatalkan order baru secara langsung lewat manipulasi
-- jam HP, tab lama, atau request langsung ke API.
-- Pembatalan oleh driver / admin / sistem (toko tutup / kedaluwarsa) tetap bebas.
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. Paksa created_at memakai jam server database agar tidak bisa dimanipulasi jam HP
create or replace function public.enforce_order_server_created_at()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_enforce_order_server_created_at on public.orders;
create trigger trg_enforce_order_server_created_at
  before insert on public.orders
  for each row execute procedure public.enforce_order_server_created_at();

-- 2. Tolak pembatalan oleh pemesan bila umur order < 75 detik (1 menit 15 detik)
create or replace function public.enforce_min_cancel_delay()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_elapsed interval;
  v_remaining integer;
begin
  if new.status <> 'cancelled' or old.status = 'cancelled' then
    return new;
  end if;

  -- Admin, service role, driver, dan sistem tetap bisa membatalkan kapan saja
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;

  -- Driver yang benar-benar ditugaskan atau pembatalan sistem tetap bebas jeda 75 detik
  if coalesce(nullif(new.cancelled_by, ''), 'customer') = 'driver' and auth.uid() = old.driver_id then
    return new;
  end if;
  if coalesce(nullif(new.cancelled_by, ''), 'customer') = 'system' then
    return new;
  end if;

  v_elapsed := now() - old.created_at;
  if v_elapsed < interval '75 seconds' then
    v_remaining := greatest(1, ceil(extract(epoch from (interval '75 seconds' - v_elapsed)))::integer);
    raise exception 'Pesanan baru bisa dibatalkan setelah 1 menit 15 detik (tunggu % detik lagi).', v_remaining;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_min_cancel_delay on public.orders;
create trigger trg_enforce_min_cancel_delay
  before update of status on public.orders
  for each row execute procedure public.enforce_min_cancel_delay();
