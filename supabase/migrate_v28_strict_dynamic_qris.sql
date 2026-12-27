-- ============================================================
-- Nesstip Migrasi v28: Wajib QRIS Dinamis Valid (EMVCo)
-- Tujuan:
-- 1. Menolak aktivasi driver baru (driver_status = 'approved')
--    jika qris_payload kosong atau bukan format QRIS Indonesia valid.
-- 2. Menolak pengambilan order (open -> accepted) jika
--    driver_qris_payload kosong atau tidak valid.
-- 3. Aman & idempoten (aman dijalankan ulang di Supabase SQL Editor).
-- ============================================================

create or replace function public.is_valid_qris_payload(raw text)
returns boolean
language sql
immutable
as $$
  select
    raw is not null
    and length(btrim(raw)) >= 40
    and btrim(raw) like '000201%'
    and position('5303360' in btrim(raw)) > 0
    and position('5802ID' in btrim(raw)) > 0
    and right(btrim(raw), 8) ~ '^6304[0-9A-Fa-f]{4}$';
$$;

-- Trigger 1: Cegah profil non-admin aktif sebagai driver tanpa QRIS Dinamis valid
create or replace function public.enforce_driver_qris_payload()
returns trigger
language plpgsql
as $$
begin
  if new.role is distinct from 'admin'
     and new.driver_status = 'approved'
     and (tg_op = 'INSERT' or old.driver_status is distinct from 'approved') then
    if not public.is_valid_qris_payload(new.qris_payload) then
      raise exception 'Wajib upload foto QRIS yang valid dan terbaca otomatis (EMVCo) sebelum mengaktifkan mode driver.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_driver_qris_payload on public.profiles;
create trigger trg_enforce_driver_qris_payload
  before insert or update on public.profiles
  for each row
  execute function public.enforce_driver_qris_payload();

-- Trigger 2: Cegah driver mengambil order (open -> accepted) jika QRIS masih statis/kosong
create or replace function public.enforce_order_driver_qris_payload()
returns trigger
language plpgsql
as $$
begin
  if old.status = 'open'
     and new.status = 'accepted'
     and new.driver_id is not null then
    if not public.is_valid_qris_payload(new.driver_qris_payload) then
      raise exception 'QRIS Dinamis driver belum valid. Upload ulang foto QRIS yang jelas di menu Profil sebelum mengambil order.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_order_driver_qris_payload on public.orders;
create trigger trg_enforce_order_driver_qris_payload
  before update on public.orders
  for each row
  execute function public.enforce_order_driver_qris_payload();

-- Opsional: Cek driver aktif yang QRIS-nya masih statis/belum valid (mis. Syahril Astro)
-- select id, full_name, phone, is_online, qris_url, left(coalesce(qris_payload, ''), 24) as qris_head
-- from public.profiles
-- where driver_status = 'approved'
--   and role <> 'admin'
--   and not public.is_valid_qris_payload(qris_payload)
-- order by full_name;

-- Opsional: Set Offline sementara driver yang belum punya QRIS Dinamis valid
-- update public.profiles
-- set is_online = false
-- where driver_status = 'approved'
--   and role <> 'admin'
--   and not public.is_valid_qris_payload(qris_payload);
