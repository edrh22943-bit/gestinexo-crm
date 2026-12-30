-- Captura de venta desde WhatsApp: ciudad y agencia en el contacto,
-- archivo del pantallazo en el mensaje y en la oportunidad.
-- NOTE: Apply only with explicit authorization (see .cursor/rules). Do not run against production from agents.

-- ---------------------------------------------------------------------------
-- contacts: ciudad y agencia Shalom leídas del chat
-- ---------------------------------------------------------------------------
alter table public.contacts
  add column if not exists city text,
  add column if not exists shalom_agency text;

comment on column public.contacts.city is
  'Ciudad de envío leída del chat de WhatsApp.';
comment on column public.contacts.shalom_agency is
  'Agencia Shalom de destino leída del chat de WhatsApp.';

-- RLS de contacts ya cubre las columnas nuevas.

-- ---------------------------------------------------------------------------
-- whatsapp_messages: archivo inbound (pantallazo)
-- ---------------------------------------------------------------------------
alter table public.whatsapp_messages
  add column if not exists media_path text,
  add column if not exists media_mime text;

comment on column public.whatsapp_messages.media_path is
  'Ruta en el bucket privado whatsapp-inbound-media.';
comment on column public.whatsapp_messages.media_mime is
  'MIME del archivo inbound de WhatsApp.';

-- ---------------------------------------------------------------------------
-- leads: ruta del pantallazo descargado (la URL pegada a mano se conserva)
-- ---------------------------------------------------------------------------
alter table public.leads
  add column if not exists payment_proof_path text;

comment on column public.leads.payment_proof_path is
  'Ruta del pantallazo descargado de WhatsApp. No implica adelanto aprobado.';

-- ---------------------------------------------------------------------------
-- Storage: bucket privado. Ruta: {organization_id}/{business_id}/whatsapp/{conversation_id}/{file}
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'whatsapp-inbound-media',
  'whatsapp-inbound-media',
  false,
  5242880,
  array[
    'image/jpeg',
    'image/png',
    'image/webp'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.whatsapp_inbound_media_tenant_ok(object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  folders text[];
  org_id uuid;
  biz_id uuid;
begin
  folders := storage.foldername(object_name);
  if folders is null or coalesce(array_length(folders, 1), 0) < 2 then
    return false;
  end if;
  if folders[1] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  if folders[2] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  org_id := folders[1]::uuid;
  biz_id := folders[2]::uuid;
  return public.is_business_member(org_id, biz_id);
end;
$$;

revoke all on function public.whatsapp_inbound_media_tenant_ok(text) from public;
grant execute on function public.whatsapp_inbound_media_tenant_ok(text) to authenticated;

drop policy if exists whatsapp_inbound_media_select_member on storage.objects;
drop policy if exists whatsapp_inbound_media_insert_member on storage.objects;
drop policy if exists whatsapp_inbound_media_update_member on storage.objects;
drop policy if exists whatsapp_inbound_media_delete_member on storage.objects;

create policy whatsapp_inbound_media_select_member
  on storage.objects for select to authenticated
  using (
    bucket_id = 'whatsapp-inbound-media'
    and public.whatsapp_inbound_media_tenant_ok(name)
  );

create policy whatsapp_inbound_media_insert_member
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'whatsapp-inbound-media'
    and public.whatsapp_inbound_media_tenant_ok(name)
  );

create policy whatsapp_inbound_media_update_member
  on storage.objects for update to authenticated
  using (
    bucket_id = 'whatsapp-inbound-media'
    and public.whatsapp_inbound_media_tenant_ok(name)
  )
  with check (
    bucket_id = 'whatsapp-inbound-media'
    and public.whatsapp_inbound_media_tenant_ok(name)
  );

create policy whatsapp_inbound_media_delete_member
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'whatsapp-inbound-media'
    and public.whatsapp_inbound_media_tenant_ok(name)
  );
