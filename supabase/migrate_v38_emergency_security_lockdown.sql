-- =========================================================================
-- Nesstip — Migrasi v38: DARURAT — Tutup Celah Banjir Storage (202k req/jam)
--                        & Bypass Moderasi Menfess Anonim + Cleanup POC
-- Aman dijalankan ulang (idempotent). Jalankan SEGERA di Supabase SQL Editor.
-- =========================================================================

-- 1. CLEANUP: Hapus postingan POC test & spam "hai hai" / "tes tes" dari public.menfess
delete from public.menfess
where body ilike '%POC%'
   or body ilike '%BYPASS MODERASI%'
   or body ilike '%by owner test%'
   or image_url ilike '%poc%'
   or lower(btrim(body)) ~ '^(hai|hi|hey|halo|hallo|tes|test|cek|p|w|ok|oke|y|ya)([\s,!?.]+(hai|hi|hey|halo|hallo|tes|test|cek|p|w|ok|oke|y|ya))+[!?.]*$'
   or lower(btrim(body)) in ('hai hai', 'hai hai hai', 'tes tes', 'halo halo', 'testing', 'test test');

-- 2. STORAGE HARDENING: Batasi ukuran & tipe MIME semua bucket + tutup upload anonim!
update storage.buckets
set file_size_limit = 1048576, -- 1 MB
    allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png', 'image/gif']
where id in ('menfess-images', 'avatars');

update storage.buckets
set file_size_limit = 2097152, -- 2 MB
    allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png']
where id in ('payment-proofs', 'driver-qris', 'jastip-receipts', 'driver-ktm');

-- Hapus policy upload & listing terbuka yang bisa dibanjiri bot (202k req/jam!)
drop policy if exists "menfess_images_insert" on storage.objects;
drop policy if exists "menfess_images_read" on storage.objects;
drop policy if exists "payment_proofs_read" on storage.objects;
drop policy if exists "jastip_receipts_read" on storage.objects;

-- Hanya user LOGIN (dan tidak sedang suspend/banned) yang boleh upload foto Menfess
create policy "menfess_images_insert_auth" on storage.objects
  for insert with check (
    bucket_id = 'menfess-images'
    and auth.uid() is not null
    and not exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.suspended_until is not null and p.suspended_until > now()
    )
  );

-- Tutup enumerasi/listing massal Storage (URL gambar langsung di bucket public tetap jalan lewat CDN!)
create policy "menfess_images_select_admin" on storage.objects
  for select using (
    bucket_id = 'menfess-images' and (owner = auth.uid() or public.is_admin())
  );

create policy "payment_proofs_select_owner_admin" on storage.objects
  for select using (
    bucket_id in ('payment-proofs', 'driver-qris') and (owner = auth.uid() or public.is_admin())
  );

create policy "jastip_receipts_select_owner_admin" on storage.objects
  for select using (
    bucket_id = 'jastip-receipts' and (owner = auth.uid() or public.is_admin())
  );

drop policy if exists "menfess_images_delete_owner_admin" on storage.objects;
create policy "menfess_images_delete_owner_admin" on storage.objects
  for delete using (
    bucket_id = 'menfess-images' and (owner = auth.uid() or public.is_admin())
  );

-- 3. TUTUP BYPASS MODERASI MENFESS: Hapus INSERT anonim & paksa status = 'pending'!
drop policy if exists "menfess_insert_anon" on public.menfess;
drop policy if exists "menfess_insert_auth_pending" on public.menfess;

create policy "menfess_insert_auth_pending" on public.menfess
  for insert with check (
    auth.uid() is not null
    and (public.is_admin() or status = 'pending')
    and char_length(body) between 5 and 500
    and not exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.suspended_until is not null and p.suspended_until > now()
    )
  );

-- Tutup insert balasan anonim langsung ke tabel (wajib login, tetap anonim bagi publik)
drop policy if exists "menfess_replies_insert_anon" on public.menfess_replies;
drop policy if exists "menfess_replies_insert_auth" on public.menfess_replies;
create policy "menfess_replies_insert_auth" on public.menfess_replies
  for insert with check (
    auth.uid() is not null
    and char_length(body) between 2 and 350
    and exists (
      select 1 from public.menfess m where m.id = menfess_id and m.status = 'approved'
    )
  );

-- 4. Perbarui RPC submit_menfess_safe: WAJIB login + status='pending' (kecuali admin)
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
  v_status text;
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
      return jsonb_build_object('ok', false, 'suspended', true, 'error', 'Akunmu sedang dibatasi dan tidak dapat mengirim menfess.');
    end if;

    if v_norm ~ '^(hai|hi|hey|halo|hallo|tes|test|cek|p|w|ok|oke|y|ya)([\s,!?.]+(hai|hi|hey|halo|hallo|tes|test|cek|p|w|ok|oke|y|ya))+[!?.]*$'
       or regexp_replace(v_norm, '\s+', '', 'g') ~ '(.)\1{7,}' then
      v_reason := 'Pesan spam/berulang';
    end if;

    if v_reason = '' then
      select count(*) into v_dup_cnt from public.menfess m
      where lower(btrim(m.body)) = v_norm and m.created_at > now() - interval '15 minutes';
      if v_dup_cnt > 0 then v_reason := 'Pesan duplikat dalam 15 menit'; end if;
    end if;

    if v_reason = '' then
      select count(*) into v_recent_cnt from public.menfess m
      where m.author_id = v_uid and m.created_at > now() - interval '30 seconds';
      if v_recent_cnt > 0 then
        v_reason := 'Mengirim terlalu cepat (< 30 detik)';
      else
        select count(*) into v_flood_cnt from public.menfess m
        where m.author_id = v_uid and m.created_at > now() - interval '2 minutes';
        if v_flood_cnt >= 3 then v_reason := 'Flooding (> 3 menfess dalam 2 menit)'; end if;
      end if;
    end if;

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
  end if;

  -- Moderasi wajib: non-admin selalu masuk status='pending' sebelum tayang!
  v_status := case when v_is_admin then 'approved' else 'pending' end;
  v_id := 'fess_' || floor(extract(epoch from clock_timestamp()) * 1000)::bigint || '_' || substr(md5(random()::text), 1, 5);
  insert into public.menfess (id, category, trigger_tag, body, image_url, likes_count, status, author_id, created_at)
  values (v_id, v_cat, coalesce(nullif(btrim(p_trigger_tag), ''), 'unnes!'), v_body, coalesce(p_image_url, ''), 0, v_status, v_uid, now())
  returning id, category, trigger_tag, body, image_url, likes_count, status, created_at
  into v_row;

  return jsonb_build_object('ok', true, 'row', to_jsonb(v_row));
end;
$$;

-- Cabut izin anon pada submit_menfess_safe!
revoke execute on function public.submit_menfess_safe(text, text, text, text) from anon;
grant execute on function public.submit_menfess_safe(text, text, text, text) to authenticated;

-- 5. Opsional: cek objek terbaru di bucket menfess-images untuk hapus file POC secara manual
-- select name, created_at, metadata->>'size' as bytes
-- from storage.objects
-- where bucket_id = 'menfess-images'
-- order by created_at desc
-- limit 30;
