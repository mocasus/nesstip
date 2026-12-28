-- v34: Blokir keras nomor WA/HP & tautan WhatsApp di catatan/alamat pesanan customer
-- Aman dijalankan ulang (idempotent). Admin tetap bisa melewati pengecekan jika diperlukan.

create or replace function public.block_wa_in_order_notes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_raw text;
  v_compact text;
begin
  -- Lewati jika admin atau tidak ada perubahan teks pada UPDATE
  if coalesce(public.is_admin(), false) then
    return new;
  end if;

  if tg_op = 'UPDATE'
     and new.item_notes is not distinct from old.item_notes
     and new.pickup_detail is not distinct from old.pickup_detail
     and new.dropoff_detail is not distinct from old.dropoff_detail then
    return new;
  end if;

  v_raw := concat_ws(' ', coalesce(new.item_notes, ''), coalesce(new.pickup_detail, ''), coalesce(new.dropoff_detail, ''));
  if btrim(v_raw) = '' then
    return new;
  end if;

  -- Deteksi tautan WhatsApp, ejaan kosong/nol delapan, atau nomor 8xx tanpa nol di depan
  if v_raw ~* '(wa\.me/|(api|chat)\.whatsapp\.com|whatsapp\.com/)'
     or v_raw ~* '\m(kosong|nol)\s*delapan\M'
     or v_raw ~ '(^|[^0-9])8[1235789]([[:space:].\-()_]*[0-9]){7,11}([^0-9]|$)' then
    raise exception 'Dilarang keras mencantumkan nomor WA/HP atau tautan WhatsApp di catatan maupun alamat. Nomor WA akan tampil otomatis setelah order diambil driver.'
      using errcode = '22023';
  end if;

  -- Hapus spasi/pemisah lalu cek pola 08..., o8..., 628..., +628...
  v_compact := regexp_replace(v_raw, '[[:space:].\-()_/*#]+', '', 'g');
  if v_compact ~ '(\+?62|[0oO])8[0-9]{7,13}' then
    raise exception 'Dilarang keras mencantumkan nomor WA/HP atau tautan WhatsApp di catatan maupun alamat. Nomor WA akan tampil otomatis setelah order diambil driver.'
      using errcode = '22023';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_block_wa_in_order_notes on public.orders;
create trigger trg_block_wa_in_order_notes
  before insert or update of item_notes, pickup_detail, dropoff_detail
  on public.orders
  for each row
  execute function public.block_wa_in_order_notes();
