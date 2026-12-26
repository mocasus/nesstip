-- =========================================================================
-- Nesstip — Migrasi v21: Pembatalan Adil oleh Driver (Toko Tutup / Order Lama)
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. Pastikan cooldown progresif HANYA menghitung pembatalan yang dilakukan pemesan sendiri
--    (tidak menghukum pemesan bila driver membatalkan karena toko tutup / stok habis / sistem)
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
  if coalesce(new.cancelled_by, 'customer') <> 'customer' or new.customer_id is null then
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
    and coalesce(cancelled_by, 'customer') = 'customer'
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

-- 2. Pastikan enforce_order_anti_spam juga hanya menghitung pembatalan oleh customer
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

  select count(*)::integer into v_active_count
  from public.orders
  where customer_id = new.customer_id
    and status in ('open', 'accepted', 'heading', 'in_progress');
  if v_active_count >= 2 then
    raise exception 'Kamu masih punya % pesanan aktif. Selesaikan dulu sebelum membuat pesanan baru.', v_active_count;
  end if;

  select max(created_at) into v_last_created
  from public.orders
  where customer_id = new.customer_id;
  if v_last_created is not null and now() - v_last_created < interval '90 seconds' then
    raise exception 'Tunggu sebentar (minimal 90 detik) sebelum membuat pesanan baru.';
  end if;

  select
    count(*) filter (where updated_at >= now() - interval '1 hour')::integer,
    count(*)::integer
  into v_cancel_1h, v_cancel_24h
  from public.orders
  where customer_id = new.customer_id
    and status = 'cancelled'
    and coalesce(cancelled_by, 'customer') = 'customer'
    and updated_at >= now() - interval '24 hours';

  if v_cancel_24h >= 5 then
    raise exception 'Terlalu banyak pembatalan dalam 24 jam (% kali). Coba pesan lagi nanti atau hubungi CS.', v_cancel_24h;
  elsif v_cancel_1h >= 3 then
    raise exception 'Terlalu banyak pembatalan dalam 1 jam (% kali). Tunggu sebentar sebelum memesan lagi.', v_cancel_1h;
  end if;

  return new;
end;
$$;
