-- =========================================================================
-- Nesstip — Migrasi v39: Menfess Auto-Tayang + Jeda Anti-Spam (Aman v38)
-- Aman dijalankan ulang (idempotent). Jalankan di Supabase SQL Editor.
--
-- Kebijakan keamanan tetap KETAT:
--   1. WAJIB login (auth.uid() is not null) — identitas tetap 100% anonim bagi publik.
--   2. Direct INSERT ke tabel public.menfess TETAP terkunci status='pending' (anti-bypass!).
--   3. Hanya RPC submit_menfess_safe yang boleh langsung tayang ('approved') SETELAH lolos:
--        - Cek suspend/banned
--        - Filter spam berulang & kata berbahaya/POC/XSS
--        - Cek duplikat 15 menit
--        - Jeda cooldown 60 detik antar kiriman
--        - Batas flood: maks 2 menfess / 5 menit & maks 10 menfess / 24 jam
--        - Auto-suspend 24 jam otomatis pada strike ke-3 dalam 10 menit
-- =========================================================================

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
  v_last_ts timestamptz;
  v_wait_sec integer := 0;
  v_flood_cnt integer := 0;
  v_daily_cnt integer := 0;
  v_dup_cnt integer := 0;
  v_strikes integer := 0;
  v_status text := 'approved';
  v_id text;
  v_row record;
begin
  if v_uid is null then
    return jsonb_build_object(
      'ok', false,
      'auth_required', true,
      'error', 'Silakan login terlebih dahulu untuk mengirim menfess (identitas tetap 100% anonim bagi publik).'
    );
  end if;

  v_cat := case
    when p_category in ('Curhat', 'Tanya', 'Cari', 'Info/Jastip', 'Crush', 'Random') then p_category
    else 'Curhat'
  end;
  v_body := left(btrim(coalesce(p_body, '')), 500);
  v_norm := lower(v_body);

  if char_length(v_body) < 5 then
    return jsonb_build_object('ok', false, 'error', 'Tulis pesan minimal 5 karakter.');
  end if;

  if not v_is_admin then
    select p.suspended_until into v_suspended from public.profiles p where p.id = v_uid;
    if v_suspended is not null and v_suspended > now() then
      return jsonb_build_object(
        'ok', false,
        'suspended', true,
        'error', 'Akunmu sedang dibatasi dan tidak dapat mengirim menfess.'
      );
    end if;

    -- 1. Filter pola spam / pesan berulang
    if v_norm ~ '^(hai|hi|hey|halo|hallo|tes|test|cek|p|w|ok|oke|y|ya)([\s,!?.]+(hai|hi|hey|halo|hallo|tes|test|cek|p|w|ok|oke|y|ya))+[!?.]*$'
       or regexp_replace(v_norm, '\s+', '', 'g') ~ '(.)\1{7,}' then
      v_reason := 'Pesan spam/berulang';
    end if;

    -- 2. Deteksi duplikat dalam 15 menit terakhir
    if v_reason = '' then
      select count(*) into v_dup_cnt from public.menfess m
      where lower(btrim(m.body)) = v_norm and m.created_at > now() - interval '15 minutes';
      if v_dup_cnt > 0 then
        v_reason := 'Pesan duplikat dalam 15 menit';
      end if;
    end if;

    -- 3. Jeda cooldown 60 detik (ramah pengguna, tidak langsung kena strike bila sekadar cepat)
    if v_reason = '' then
      select max(m.created_at) into v_last_ts
      from public.menfess m
      where m.author_id = v_uid;

      if v_last_ts is not null and v_last_ts > now() - interval '60 seconds' then
        v_wait_sec := greatest(1, ceil(extract(epoch from ((v_last_ts + interval '60 seconds') - now())))::integer);
        return jsonb_build_object(
          'ok', false,
          'cooldown_sec', v_wait_sec,
          'error', format('Tunggu %s detik lagi sebelum mengirim menfess berikutnya.', v_wait_sec)
        );
      end if;
    end if;

    -- 4. Anti-flood: maks 2 menfess / 5 menit & maks 10 menfess / 24 jam
    if v_reason = '' then
      select count(*) into v_flood_cnt from public.menfess m
      where m.author_id = v_uid and m.created_at > now() - interval '5 minutes';
      if v_flood_cnt >= 2 then
        return jsonb_build_object(
          'ok', false,
          'cooldown_sec', 120,
          'error', 'Batas sementara tercapai (maks 2 menfess per 5 menit). Tunggu sebentar ya.'
        );
      end if;

      select count(*) into v_daily_cnt from public.menfess m
      where m.author_id = v_uid and m.created_at > now() - interval '24 hours';
      if v_daily_cnt >= 10 then
        return jsonb_build_object(
          'ok', false,
          'error', 'Batas harian tercapai (maks 10 menfess per 24 jam). Coba lagi besok.'
        );
      end if;
    end if;

    -- Jika terdeteksi spam/duplikat -> catat strike & auto-suspend 24 jam pada pelanggaran ke-3 dalam 10 menit
    if v_reason <> '' then
      insert into public.menfess_spam_strikes (user_id, reason, sample)
      values (v_uid, v_reason, left(v_body, 120));

      select count(*) into v_strikes from public.menfess_spam_strikes s
      where s.user_id = v_uid and s.created_at > now() - interval '10 minutes';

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

    -- 5. Jika mengandung pola skrip/exploit/POC -> tahan ke antrean moderasi admin
    if v_norm ~ '(<script|javascript:|onerror\s*=|onload\s*=|bypass\s+moderasi|poc\s+bypass)' then
      v_status := 'pending';
    end if;
  end if;

  v_id := 'fess_' || floor(extract(epoch from clock_timestamp()) * 1000)::bigint || '_' || substr(md5(random()::text), 1, 5);
  insert into public.menfess (id, category, trigger_tag, body, image_url, likes_count, status, author_id, created_at)
  values (v_id, v_cat, coalesce(nullif(btrim(p_trigger_tag), ''), 'unnes!'), v_body, coalesce(p_image_url, ''), 0, v_status, v_uid, now())
  returning id, category, trigger_tag, body, image_url, likes_count, status, created_at
  into v_row;

  return jsonb_build_object('ok', true, 'row', to_jsonb(v_row));
end;
$$;

-- Tetap cabut akses anon (wajib login, tapi tetap 100% anonim bagi publik!)
revoke execute on function public.submit_menfess_safe(text, text, text, text) from anon;
grant execute on function public.submit_menfess_safe(text, text, text, text) to authenticated;
