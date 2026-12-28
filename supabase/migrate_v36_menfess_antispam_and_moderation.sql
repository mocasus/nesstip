-- =========================================================================
-- Nesstip — Migrasi v36: Hapus Spam Menfess "hai hai" + Anti-Spam & Ban Pengirim
-- Catatan: menfess tetap 100% anonim bagi publik (kolom author_id TIDAK pernah
-- ditampilkan di web publik; hanya terlihat oleh admin untuk moderasi/ban).
-- Aman dijalankan ulang (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. Bersihkan spam "hai hai" / "tes tes" / sapaan berulang yang sudah masuk
delete from public.menfess
where lower(btrim(body)) ~ '^(hai|hi|hey|halo|hallo|tes|test|cek|p|w|ok|oke|y|ya)([\s,!?.]+(hai|hi|hey|halo|hallo|tes|test|cek|p|w|ok|oke|y|ya))+[!?.]*$'
   or lower(btrim(body)) in ('hai hai', 'hai hai hai', 'tes tes', 'halo halo', 'testing', 'test test');

-- 2. Tambah kolom author_id (hanya untuk moderasi admin & anti-spam server-side)
alter table public.menfess
  add column if not exists author_id uuid references public.profiles(id) on delete set null;

create index if not exists menfess_author_created_idx on public.menfess (author_id, created_at desc);

-- 3. Wajibkan akun tidak sedang di-suspend/banned, blokir spam berulang, duplikat 15 mnt & jeda 30 detik
create or replace function public.enforce_menfess_antispam()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_norm text;
  v_suspended timestamptz;
  v_recent_count integer;
  v_dup_count integer;
begin
  -- Lewati bila admin
  if coalesce(public.is_admin(), false) then
    return new;
  end if;

  -- Rekam auth.uid() otomatis bila login
  if new.author_id is null and auth.uid() is not null then
    new.author_id := auth.uid();
  end if;

  -- Blokir akun yang sedang suspend/banned
  if new.author_id is not null then
    select p.suspended_until into v_suspended
    from public.profiles p
    where p.id = new.author_id;

    if v_suspended is not null and v_suspended > now() then
      raise exception 'Akunmu sedang dibatasi dan tidak dapat mengirim menfess.'
        using errcode = '42501';
    end if;

    -- Cooldown 30 detik per akun (tidak bisa dilewati lewat incognito / hapus localStorage)
    select count(*) into v_recent_count
    from public.menfess m
    where m.author_id = new.author_id
      and m.created_at > now() - interval '30 seconds';

    if v_recent_count > 0 then
      raise exception 'Tunggu minimal 30 detik sebelum mengirim menfess lagi.'
        using errcode = '22023';
    end if;
  end if;

  v_norm := lower(btrim(coalesce(new.body, '')));

  -- Blokir spam sapaan/tes berulang & karakter spam
  if v_norm ~ '^(hai|hi|hey|halo|hallo|tes|test|cek|p|w|ok|oke|y|ya)([\s,!?.]+(hai|hi|hey|halo|hallo|tes|test|cek|p|w|ok|oke|y|ya))+[!?.]*$'
     or regexp_replace(v_norm, '\s+', '', 'g') ~ '(.)\1{7,}' then
    raise exception 'Pesan terdeteksi spam/berulang. Tulis pesan yang jelas dan bermakna.'
      using errcode = '22023';
  end if;

  -- Blokir pesan duplikat persis dalam 15 menit terakhir
  select count(*) into v_dup_count
  from public.menfess m
  where lower(btrim(m.body)) = v_norm
    and m.created_at > now() - interval '15 minutes';

  if v_dup_count > 0 then
    raise exception 'Pesan yang sama baru saja dikirim. Hindari mengirim spam berulang.'
      using errcode = '22023';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_menfess_antispam on public.menfess;
create trigger trg_enforce_menfess_antispam
  before insert on public.menfess
  for each row
  execute function public.enforce_menfess_antispam();
