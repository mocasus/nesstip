-- =========================================================================
-- Nesstip — Migrasi v33: Sembunyikan Nomor WA Setelah Pesanan Selesai
-- Nomor WA hanya dibuka saat order aktif (accepted / heading / in_progress).
-- Setelah status 'completed' atau 'cancelled', hanya Admin yang dapat melihatnya.
-- Aman dijalankan berkali-kali (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

create or replace function public.get_order_counterparty_contact(p_order_id text)
returns table (
  id uuid,
  full_name text,
  phone text,
  vehicle_info text,
  avatar_url text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders%rowtype;
  v_target uuid;
  v_is_admin boolean := public.is_admin();
begin
  if v_uid is null then
    return;
  end if;

  select * into v_order from public.orders where orders.id::text = p_order_id limit 1;
  if not found then
    return;
  end if;

  if v_order.driver_id is null then
    return;
  end if;

  -- Privasi ketat: setelah selesai/batal, sembunyikan nomor WA untuk non-admin!
  if not v_is_admin and v_order.status not in ('accepted', 'heading', 'in_progress') then
    return;
  end if;

  if v_uid = v_order.customer_id then
    v_target := v_order.driver_id;
  elsif v_uid = v_order.driver_id then
    v_target := v_order.customer_id;
  elsif v_is_admin then
    v_target := v_order.customer_id;
  else
    return;
  end if;

  return query
    select p.id, p.full_name, coalesce(p.phone, ''), coalesce(p.vehicle_info, ''), coalesce(p.avatar_url, '')
    from public.profiles p
    where p.id = v_target
    limit 1;
end;
$$;

grant execute on function public.get_order_counterparty_contact(text) to authenticated;
