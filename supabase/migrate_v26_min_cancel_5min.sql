-- =========================================================================
-- Nesstip — Migrasi v26: Kunci Minimal 5 Menit (300 dtk) Sebelum Batal
-- Mengganti jeda v25 (75 detik) menjadi 300 detik (5 menit) untuk mencegah
-- pemesan membatalkan order baru secara langsung lewat manipulasi jam HP,
-- tab lama, atau request langsung ke API.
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

-- 2. Tolak pembatalan oleh pemesan bila umur order < 300 detik (5 menit)
create or replace function public.enforce_min_cancel_delay()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_elapsed interval;
  v_remaining integer;
  v_min integer;
  v_sec integer;
begin
  if new.status <> 'cancelled' or old.status = 'cancelled' then
    return new;
  end if;

  -- Admin, service role, driver, dan sistem tetap bisa membatalkan kapan saja
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;

  -- Driver yang benar-benar ditugaskan atau pembatalan sistem tetap bebas jeda 5 menit
  if coalesce(nullif(new.cancelled_by, ''), 'customer') = 'driver' and auth.uid() = old.driver_id then
    return new;
  end if;
  if coalesce(nullif(new.cancelled_by, ''), 'customer') = 'system' then
    return new;
  end if;

  v_elapsed := now() - old.created_at;
  if v_elapsed < interval '300 seconds' then
    v_remaining := greatest(1, ceil(extract(epoch from (interval '300 seconds' - v_elapsed)))::integer);
    v_min := v_remaining / 60;
    v_sec := v_remaining % 60;
    if v_min > 0 then
      raise exception 'Pesanan baru bisa dibatalkan setelah 5 menit (tunggu %m %d lagi).', v_min, lpad(v_sec::text, 2, '0');
    else
      raise exception 'Pesanan baru bisa dibatalkan setelah 5 menit (tunggu % detik lagi).', v_sec;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_min_cancel_delay on public.orders;
create trigger trg_enforce_min_cancel_delay
  before update of status on public.orders
  for each row execute procedure public.enforce_min_cancel_delay();
