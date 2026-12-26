-- =========================================================================
-- Nesstip — Migrasi v22: Batas Ketat Anti-Spam Per Akun (Maks. 2x)
-- Akun BERBEDA tetap lolos normal; hanya 1 akun yang spam > 2x yang diblokir.
-- Pembatalan oleh driver/admin/sistem (toko tutup) TIDAK menghitung kuota batal pemesan.
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. Ketatkan enforce_order_anti_spam() per customer_id
create or replace function public.enforce_order_anti_spam()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_prof public.profiles%rowtype;
  v_active_count integer := 0;
  v_created_15m integer := 0;
  v_last_created timestamptz;
  v_cancel_1h integer := 0;
  v_cancel_24h integer := 0;
begin
  -- Izinkan seed / service role & admin
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;

  select * into v_prof from public.profiles where id = new.customer_id;

  if v_prof.suspended_until is not null and v_prof.suspended_until > now() then
    raise exception 'Akunmu sedang disuspend sementara dan tidak bisa membuat pesanan.';
  end if;

  if v_prof.cancel_cooldown_until is not null and v_prof.cancel_cooldown_until > now() then
    raise exception 'Kamu masih dalam jeda pembatalan. Tunggu sampai % sebelum memesan lagi.',
      to_char(v_prof.cancel_cooldown_until at time zone 'Asia/Jakarta', 'HH24:MI WIB');
  end if;

  -- Maksimal 2 pesanan aktif bersamaan per akun
  select count(*)::integer into v_active_count
  from public.orders
  where customer_id = new.customer_id
    and status in ('open', 'accepted', 'heading', 'in_progress');
  if v_active_count >= 2 then
    raise exception 'Kamu masih punya % pesanan aktif (maks. 2). Selesaikan dulu sebelum memesan lagi.', v_active_count;
  end if;

  -- Maksimal 2 pesanan dibuat dalam 15 menit oleh 1 akun
  -- (order yang ditutup driver/admin/sistem karena toko tutup tidak dihitung)
  select count(*)::integer into v_created_15m
  from public.orders
  where customer_id = new.customer_id
    and created_at >= now() - interval '15 minutes'
    and coalesce(nullif(cancelled_by, ''), 'customer') not in ('driver', 'admin', 'system');
  if v_created_15m >= 2 then
    raise exception 'Batas pesan tercapai (maks. 2 pesanan per 15 menit per akun). Tunggu sebentar ya.';
  end if;

  -- Jeda minimum 90 detik antar order dari 1 akun
  select max(created_at) into v_last_created
  from public.orders
  where customer_id = new.customer_id;
  if v_last_created is not null and now() - v_last_created < interval '90 seconds' then
    raise exception 'Tunggu sebentar (minimal 90 detik) sebelum membuat pesanan baru.';
  end if;

  -- 1 akun tidak bisa spam buat -> batal > 2x (hanya hitung batal oleh customer sendiri)
  select
    count(*) filter (where updated_at >= now() - interval '1 hour')::integer,
    count(*)::integer
  into v_cancel_1h, v_cancel_24h
  from public.orders
  where customer_id = new.customer_id
    and status = 'cancelled'
    and coalesce(nullif(cancelled_by, ''), 'customer') = 'customer'
    and updated_at >= now() - interval '24 hours';

  if v_cancel_1h >= 2 then
    raise exception 'Kamu sudah membatalkan % kali dalam 1 jam (maks. 2). Tunggu jeda selesai sebelum memesan lagi.', v_cancel_1h;
  elsif v_cancel_24h >= 3 then
    raise exception 'Terlalu banyak pembatalan dalam 24 jam (% kali). Coba pesan lagi nanti atau hubungi CS.', v_cancel_24h;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_order_anti_spam on public.orders;
create trigger trg_enforce_order_anti_spam
  before insert on public.orders
  for each row execute procedure public.enforce_order_anti_spam();

-- 2. Cooldown progresif langsung aktif pada batal ke-2 dalam 1 jam (15 menit)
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
  if coalesce(nullif(new.cancelled_by, ''), 'customer') <> 'customer' or new.customer_id is null then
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
    and coalesce(nullif(cancelled_by, ''), 'customer') = 'customer'
    and updated_at >= now() - interval '24 hours';

  if v_cancel_24h >= 3 then
    v_cooldown := now() + interval '2 hours';
  elsif v_cancel_1h >= 2 then
    v_cooldown := now() + interval '15 minutes';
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
