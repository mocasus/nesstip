-- =========================================================================
-- Nesstip — Migrasi v35: RPC Aman QRIS Donasi Admin & Patch Note v3.3.0
-- Aman dijalankan ulang (idempotent). Jalankan di Supabase SQL Editor.
-- =========================================================================

-- 1. RPC aman yang hanya mengembalikan QRIS & catatan donasi owner (tanpa email/WA)
create or replace function public.get_owner_donation_qris()
returns table (
  qris_payload text,
  qris_url text,
  note text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payload text := '';
  v_url text := '';
  v_note text := '';
begin
  select coalesce(value, '') into v_payload from public.app_settings where key = 'owner_donation_qris_payload';
  select coalesce(value, '') into v_url from public.app_settings where key = 'owner_donation_qris_url';
  select coalesce(value, '') into v_note from public.app_settings where key = 'owner_donation_note';

  if btrim(coalesce(v_payload, '')) = '' and btrim(coalesce(v_url, '')) = '' then
    select coalesce(p.qris_payload, ''), coalesce(p.qris_url, '')
      into v_payload, v_url
    from public.profiles p
    where p.role = 'admin'
      and (btrim(coalesce(p.qris_payload, '')) <> '' or btrim(coalesce(p.qris_url, '')) <> '')
    order by
      case when btrim(coalesce(p.qris_payload, '')) <> '' then 0 else 1 end,
      p.updated_at desc
    limit 1;
  end if;

  return query select coalesce(v_payload, ''), coalesce(v_url, ''), coalesce(v_note, '');
end;
$$;

grant execute on function public.get_owner_donation_qris() to anon, authenticated;

-- 2. Patch Note publik v3.3.0 (khusus informasi pengguna, tanpa detail internal admin)
insert into public.patch_notes (id, version, title, summary, items, published, released_at)
values (
  'pn_v3_3_0',
  'v3.3.0',
  'Privasi Nomor WA, QRIS Fleksibel & Dukungan Nesstip',
  'Perlindungan privasi yang lebih ketat, penyesuaian nominal QRIS kesepakatan bersama, dan menu dukungan sukarela untuk perawatan web.',
  '[
    {"type":"security","text":"Nomor WA & tautan WhatsApp diblokir otomatis di catatan maupun alamat pesanan — nomor hanya tampil setelah order diambil driver."},
    {"type":"security","text":"Nomor WA otomatis disembunyikan kembali setelah pelayanan selesai demi menjaga privasi."},
    {"type":"new","text":"Penyesuaian nominal QRIS dua arah (berdasarkan kesepakatan bersama) langsung tercatat rapi di riwayat chat pesanan."},
    {"type":"new","text":"Menu sukarela Dukung Nesstip lewat QRIS dinamis dengan nominal bebas untuk membantu biaya server & perawatan web."},
    {"type":"adjust","text":"Tampilan Patch Notes dan popup notifikasi lebih rapi, terstruktur, dan nyaman dibaca di HP."}
  ]'::jsonb,
  true,
  now()
)
on conflict (id) do update set
  version = excluded.version,
  title = excluded.title,
  summary = excluded.summary,
  items = excluded.items,
  published = excluded.published,
  updated_at = now();

-- 3. Notifikasi in-app untuk patch note v3.3.0 (idempotent)
insert into public.notifications (id, user_id, category, title, body, link_tab)
values (
  'ntf_release_v330',
  null,
  'update',
  'Update v3.3.0 — Privasi WA & QRIS Fleksibel',
  'Nomor WA kini dilindungi lebih ketat, nominal QRIS bisa disesuaikan kesepakatan bersama, dan tersedia menu dukungan sukarela untuk Nesstip.',
  'patch_notes'
)
on conflict (id) do update set
  title = excluded.title,
  body = excluded.body,
  link_tab = excluded.link_tab;
