-- =========================================================================
-- Nesstip — Migrasi v11: Grace Period Online 15 Menit (last_seen_at)
-- User/driver tetap terlihat online selama 15 menit setelah menutup web.
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

alter table public.profiles add column if not exists last_seen_at timestamptz not null default now();
create index if not exists profiles_last_seen_idx on public.profiles (last_seen_at desc);

-- Perbarui get_lobby_snapshot agar Landing Page menampilkan jumlah online 15 menit terakhir
create or replace function public.get_lobby_snapshot()
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_drivers jsonb;
  v_orders jsonb;
  v_announcements jsonb;
  v_online_15m integer;
begin
  select count(*)::integer into v_online_15m
  from public.profiles
  where last_seen_at >= now() - interval '15 minutes';

  select coalesce(jsonb_agg(row_to_json(d)), '[]'::jsonb) into v_drivers
  from (
    select
      p.id,
      p.full_name,
      p.avatar_url,
      p.vehicle_info,
      p.is_online,
      p.last_seen_at,
      p.is_unnes_verified,
      p.is_admin_recommended,
      p.rating_avg,
      p.rating_count,
      (select count(*)::integer from public.orders o where o.driver_id = p.id and o.status = 'completed') as completed_count
    from public.profiles p
    where p.driver_status = 'approved' and p.role <> 'admin'
    order by
      (p.is_online and p.last_seen_at >= now() - interval '15 minutes') desc,
      p.is_admin_recommended desc,
      p.rating_avg desc
    limit 12
  ) d;

  select coalesce(jsonb_agg(row_to_json(o)), '[]'::jsonb) into v_orders
  from (
    select
      id,
      service_type,
      pickup_detail,
      dropoff_detail,
      distance_km,
      status,
      created_at
    from public.orders
    where status <> 'cancelled'
    order by created_at desc
    limit 8
  ) o;

  select coalesce(jsonb_agg(row_to_json(a)), '[]'::jsonb) into v_announcements
  from (
    select *
    from public.announcements
    where active = true
    order by created_at desc
    limit 6
  ) a;

  return jsonb_build_object(
    'online_15m', coalesce(v_online_15m, 0),
    'drivers', v_drivers,
    'recent_orders', v_orders,
    'announcements', v_announcements
  );
end;
$$;

grant execute on function public.get_lobby_snapshot() to anon, authenticated;
