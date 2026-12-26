-- =========================================================================
-- Nesstip — Migrasi v17: Auto-Cancel Order Terbuka Setelah 24 Jam
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. Fungsi pembatalan otomatis untuk order 'open' yang tidak diambil > 24 jam
--    (untuk order terjadwal, dihitung 24 jam setelah waktu scheduled_at)
create or replace function public.expire_stale_open_orders()
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  v_count integer := 0;
begin
  update public.orders
  set
    status = 'cancelled',
    cancel_reason = '[Sistem] Pesanan otomatis dibatalkan karena tidak ada driver yang mengambil dalam 24 jam.',
    cancelled_by = 'system',
    updated_at = now()
  where status = 'open'
    and driver_id is null
    and coalesce(scheduled_at, created_at) < now() - interval '24 hours';

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Izinkan pemanggilan aman via RPC oleh user login maupun service role
revoke all on function public.expire_stale_open_orders() from public;
grant execute on function public.expire_stale_open_orders() to authenticated, service_role;

-- 2. Opsional: jadwalkan otomatis tiap 15 menit bila ekstensi pg_cron aktif di Supabase
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('nesstip-expire-stale-orders');
    perform cron.schedule(
      'nesstip-expire-stale-orders',
      '*/15 * * * *',
      $job$select public.expire_stale_open_orders();$job$
    );
  end if;
exception
  when others then
    -- pg_cron mungkin belum aktif di plan ini; fungsi tetap berjalan lewat RPC/backend
    null;
end $$;
