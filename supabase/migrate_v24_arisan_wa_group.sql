-- Nesstip Migration v24: Link Grup WhatsApp pada Arisan Resmi Admin
-- Jalankan di Supabase SQL Editor setelah migrate_v23_arisan.sql.

alter table public.arisan_groups
  add column if not exists wa_group_link text not null default '';

-- Pastikan constraint hanya menerima link kosong atau link invite WhatsApp resmi
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'arisan_groups_wa_group_link_check'
  ) then
    alter table public.arisan_groups
      add constraint arisan_groups_wa_group_link_check
      check (
        wa_group_link = ''
        or wa_group_link ~* '^https://chat\.whatsapp\.com/[A-Za-z0-9_-]{10,48}(\?.*)?$'
      );
  end if;
end $$;
