-- =========================================================================
-- Nesstip — Migrasi v37: Auto-Suspend 3x Strike Spam Menfess (Anti-Rollback)
-- Aman dijalankan ulang (idempotent). Jalankan di Supabase SQL Editor.
-- Menggunakan RPC JSON (tidak RAISE EXCEPTION saat spam) agar pencatatan
-- strike & update profiles.suspended_until benar-benar tersimpan (tidak rollback).
-- =========================================================================

-- 1. Tabel privat pencatat pelanggaran spam Menfess (tidak bisa dibaca/ditulis publik)
create table if not exists public.menfess_spam_strikes (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null default '',
  sample text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists menfess_spam_strikes_user_idx
  on public.menfess_spam_strikes (user_id, created_at desc);

alter table public.menfess_spam_strikes enable row level security;

drop policy if exists "menfess_strikes_admin_read" on public.menfess_spam_strikes;
create policy "menfess_strikes_admin_read" on public.menfess_spam_strikes
  for select using (public.is_admin());

-- 2. Pastikan kolom author_id ada di public.menfess (idempotent jika v36 belum dijalankan)
alter table public.menfess
  add column if not exists author_id uuid references public.profiles(id) on delete set null;

-- 3. RPC aman submit_menfess_safe: catat strike & auto-suspend 24 jam pada strike ke-3 dalam 10 menit
create or replace function public.submit_menfess_safe(
  p_category text default 'Curhat',
  p_trigger_tag text default 'unnes!',
  p_body text default '',
  p_image_url text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := coalesce(public.is_admin(), false);
  v_cat text;
  v_body text;
  v_norm text;
  v_suspended timestamptz;
  v_reason text := '';
  v_recent_cnt integer := 0;
  v_flood_cnt integer := 0;
  v_dup_cnt integer := 0;
  v_strikes integer := 0;
  v_id text;
  v_row record;
begin
  v_cat := case
    when p_category in ('Curhat', 'Tanya', 'Cari', 'Info/Jastip', 'Crush', 'Random') then p_category
    else 'Curhat'
  end;
  v_body := left(btrim(coalesce(p_body, '')), 500);
  v_norm := lower(v_body);

  if char_length(v_body) < 5 then
    return jsonb_build_object('ok', false, 'error', 'Tulis pesan minimal 5 karakter.');
  end if;

  -- Cek status suspend/banned user
  if v_uid is not null and not v_is_admin then
    select p.suspended_until into v_suspended
    from public.profiles p
    where p.id = v_uid;

    if v_suspended is not null and v_suspended > now() then
      return jsonb_build_object(
        'ok', false,
        'suspended', true,
        'error', 'Akunmu sedang dibatasi dan tidak dapat mengirim menfess.'
      );
    end if;
  end if;

  if not v_is_admin then
    -- Deteksi spam sapaan berulang / karakter repetitif
    if v_norm ~ '^(hai|hi|hey|halo|hallo|tes|test|cek|p|w|ok|oke|y|ya)([\s,!?.]+(hai|hi|hey|halo|hallo|tes|test|cek|p|w|ok|oke|y|ya))+[!?.]*$'
       or regexp_replace(v_norm, '\s+', '', 'g') ~ '(.)\1{7,}' then
      v_reason := 'Pesan spam/berulang';
    end if;

    -- Deteksi duplikat dalam 15 menit terakhir
    if v_reason = '' then
      select count(*) into v_dup_cnt
      from public.menfess m
      where lower(btrim(m.body)) = v_norm
        and m.created_at > now() - interval '15 minutes';
      if v_dup_cnt > 0 then
        v_reason := 'Pesan duplikat dalam 15 menit';
      end if;
    end if;

    -- Deteksi cooldown < 30 detik & flood >= 3 kiriman dalam 2 menit
    if v_reason = '' and v_uid is not null then
      select count(*) into v_recent_cnt
      from public.menfess m
      where m.author_id = v_uid
        and m.created_at > now() - interval '30 seconds';
      if v_recent_cnt > 0 then
        v_reason := 'Mengirim terlalu cepat (< 30 detik)';
      else
        select count(*) into v_flood_cnt
        from public.menfess m
        where m.author_id = v_uid
          and m.created_at > now() - interval '2 minutes';
        if v_flood_cnt >= 3 then
          v_reason := 'Flooding (> 3 menfess dalam 2 menit)';
        end if;
      end if;
    end if;

    -- Jika melanggar -> catat strike & auto-suspend 24 jam pada pelanggaran ke-3 dalam 10 menit!
    if v_reason <> '' then
      if v_uid is not null then
        insert into public.menfess_spam_strikes (user_id, reason, sample)
        values (v_uid, v_reason, left(v_body, 120));

        select count(*) into v_strikes
        from public.menfess_spam_strikes s
        where s.user_id = v_uid
          and s.created_at > now() - interval '10 minutes';

        if v_strikes >= 3 then
          update public.profiles
          set suspended_until = now() + interval '24 hours',
              suspend_reason = 'Otomatis: spam berulang di Menfess (3× peringatan dalam 10 menit).',
              is_online = false,
              updated_at = now()
          where id = v_uid;

          return jsonb_build_object(
            'ok', false,
            'auto_suspended', true,
            'strikes', v_strikes,
            'error', 'Akun disuspend otomatis 24 jam karena terdeteksi spam berulang di Menfess (3/3).'
          );
        end if;

        return jsonb_build_object(
          'ok', false,
          'auto_suspended', false,
          'strikes', v_strikes,
          'error', format('%s (peringatan %s/3 — pelanggaran ke-3 otomatis suspend 24 jam).', v_reason, v_strikes)
        );
      end if;

      return jsonb_build_object(
        'ok', false,
        'error', format('%s. Tulis pesan yang jelas dan tunggu sebentar sebelum mengirim lagi.', v_reason)
      );
    end if;
  end if;

  -- Bersih: simpan menfess dengan author_id tersembunyi untuk moderasi admin
  v_id := 'fess_' || floor(extract(epoch from clock_timestamp()) * 1000)::bigint || '_' || substr(md5(random()::text), 1, 5);
  insert into public.menfess (id, category, trigger_tag, body, image_url, likes_count, status, author_id, created_at)
  values (v_id, v_cat, coalesce(nullif(btrim(p_trigger_tag), ''), 'unnes!'), v_body, coalesce(p_image_url, ''), 0, 'approved', v_uid, now())
  returning id, category, trigger_tag, body, image_url, likes_count, status, created_at
  into v_row;

  return jsonb_build_object(
    'ok', true,
    'row', to_jsonb(v_row)
  );
end;
$$;

grant execute on function public.submit_menfess_safe(text, text, text, text) to anon, authenticated;
