-- =========================================================================
-- Nesstip — Migrasi v27: Paket Ojol (#2 Rating 2 Arah, #3 Batas Batal Harian,
-- #5 Pengingat Order Terbuka > 10 Menit)
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. Rating balik dari Driver ke Customer (#2)
alter table public.orders
  add column if not exists customer_rating integer;

alter table public.orders
  add column if not exists customer_review text default '';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'orders_customer_rating_check'
  ) then
    alter table public.orders
      add constraint orders_customer_rating_check
      check (customer_rating is null or (customer_rating between 1 and 5));
  end if;
end $$;

-- 2. Kolom penanda pengingat otomatis order open > 10 menit (#5)
alter table public.orders
  add column if not exists open_reminder_sent_at timestamptz;

create index if not exists orders_open_reminder_idx
  on public.orders (status, created_at)
  where status = 'open' and driver_id is null and open_reminder_sent_at is null;

-- 3. Pastikan kolom cooldown pembatalan tersedia di profiles (#3)
alter table public.profiles
  add column if not exists cancel_penalty_count integer not null default 0;

alter table public.profiles
  add column if not exists cancel_cooldown_until timestamptz;

-- 4. Auto-suspend ringan 30 menit bila pemesan batal >= 3x dalam 24 jam (#3)
-- Alasan bebas sanksi (cancelled_by in 'driver', 'system', 'admin') tidak dihitung.
create or replace function public.enforce_daily_cancel_limit()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_cancels_24h integer;
  v_cooldown timestamptz;
begin
  if new.status <> 'cancelled' or old.status = 'cancelled' then
    return new;
  end if;

  if coalesce(nullif(new.cancelled_by, ''), 'customer') in ('driver', 'system', 'admin') then
    return new;
  end if;

  if new.customer_id is null then
    return new;
  end if;

  select count(*) into v_cancels_24h
  from public.orders o
  where o.customer_id = new.customer_id
    and o.status = 'cancelled'
    and coalesce(nullif(o.cancelled_by, ''), 'customer') not in ('driver', 'system', 'admin')
    and o.created_at >= now() - interval '24 hours';

  if v_cancels_24h >= 3 then
    v_cooldown := now() + interval '30 minutes';
    update public.profiles
    set
      cancel_penalty_count = coalesce(cancel_penalty_count, 0) + 1,
      cancel_cooldown_until = greatest(coalesce(cancel_cooldown_until, now()), v_cooldown),
      updated_at = now()
    where id = new.customer_id;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_daily_cancel_limit on public.orders;
create trigger trg_enforce_daily_cancel_limit
  after update of status on public.orders
  for each row execute procedure public.enforce_daily_cancel_limit();

-- 5. Cegah pembuatan order baru saat akun sedang jeda auto-suspend batal (#3)
create or replace function public.block_order_during_cancel_cooldown()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_until timestamptz;
  v_left_min integer;
begin
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;

  select cancel_cooldown_until into v_until
  from public.profiles
  where id = new.customer_id;

  if v_until is not null and v_until > now() then
    v_left_min := greatest(1, ceil(extract(epoch from (v_until - now())) / 60.0)::integer);
    raise exception 'Akun kamu sedang dalam jeda pembatalan otomatis (coba lagi sekitar % menit).', v_left_min;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_block_order_during_cancel_cooldown on public.orders;
create trigger trg_block_order_during_cancel_cooldown
  before insert on public.orders
  for each row execute procedure public.block_order_during_cancel_cooldown();
