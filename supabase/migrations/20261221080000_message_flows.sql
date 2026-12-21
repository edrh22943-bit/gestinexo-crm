-- Flujos de mensajes de venta (WhatsApp): nombre + pasos ordenados (texto y/o media).
-- Bucket privado message-flow-media con RLS por organization_id / business_id en la ruta.
-- NOTE: Apply only with explicit authorization (see .cursor/rules). Do not run against production from agents.

-- ---------------------------------------------------------------------------
-- message_flows
-- ---------------------------------------------------------------------------
create table if not exists public.message_flows (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint message_flows_business_belongs_to_org
    foreign key (organization_id, business_id)
    references public.businesses (organization_id, id),
  constraint message_flows_name_not_blank
    check (length(trim(name)) > 0)
);

create index if not exists message_flows_organization_business_idx
  on public.message_flows (organization_id, business_id);

-- ---------------------------------------------------------------------------
-- message_flow_steps (texto y/o imagen/video; position ordena el flujo)
-- ---------------------------------------------------------------------------
create table if not exists public.message_flow_steps (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  flow_id uuid not null references public.message_flows (id) on delete cascade,
  position integer not null default 0,
  body_text text,
  media_kind text,
  media_path text,
  media_mime text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint message_flow_steps_business_belongs_to_org
    foreign key (organization_id, business_id)
    references public.businesses (organization_id, id),
  constraint message_flow_steps_media_kind_check
    check (media_kind is null or media_kind in ('image', 'video')),
  constraint message_flow_steps_media_pair_check
    check (
      (media_path is null and media_kind is null and media_mime is null)
      or (media_path is not null and media_kind is not null)
    ),
  constraint message_flow_steps_content_check
    check (
      (body_text is not null and length(trim(body_text)) > 0)
      or media_path is not null
    )
);

create index if not exists message_flow_steps_flow_position_idx
  on public.message_flow_steps (flow_id, position);

create index if not exists message_flow_steps_organization_business_idx
  on public.message_flow_steps (organization_id, business_id);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.message_flows enable row level security;
alter table public.message_flow_steps enable row level security;

drop policy if exists message_flows_select_member on public.message_flows;
drop policy if exists message_flows_insert_member on public.message_flows;
drop policy if exists message_flows_update_member on public.message_flows;
drop policy if exists message_flows_delete_member on public.message_flows;

create policy message_flows_select_member
  on public.message_flows for select to authenticated
  using (public.is_business_member(organization_id, business_id));
create policy message_flows_insert_member
  on public.message_flows for insert to authenticated
  with check (public.is_business_member(organization_id, business_id));
create policy message_flows_update_member
  on public.message_flows for update to authenticated
  using (public.is_business_member(organization_id, business_id))
  with check (public.is_business_member(organization_id, business_id));
create policy message_flows_delete_member
  on public.message_flows for delete to authenticated
  using (public.is_business_member(organization_id, business_id));

drop policy if exists message_flow_steps_select_member on public.message_flow_steps;
drop policy if exists message_flow_steps_insert_member on public.message_flow_steps;
drop policy if exists message_flow_steps_update_member on public.message_flow_steps;
drop policy if exists message_flow_steps_delete_member on public.message_flow_steps;

create policy message_flow_steps_select_member
  on public.message_flow_steps for select to authenticated
  using (public.is_business_member(organization_id, business_id));
create policy message_flow_steps_insert_member
  on public.message_flow_steps for insert to authenticated
  with check (public.is_business_member(organization_id, business_id));
create policy message_flow_steps_update_member
  on public.message_flow_steps for update to authenticated
  using (public.is_business_member(organization_id, business_id))
  with check (public.is_business_member(organization_id, business_id));
create policy message_flow_steps_delete_member
  on public.message_flow_steps for delete to authenticated
  using (public.is_business_member(organization_id, business_id));

-- ---------------------------------------------------------------------------
-- Storage: bucket privado. Ruta: {organization_id}/{business_id}/{flow_id}/{step_id}/{file}
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'message-flow-media',
  'message-flow-media',
  false,
  16777216,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'video/mp4',
    'video/webm',
    'video/quicktime'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.message_flow_media_tenant_ok(object_name text)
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

revoke all on function public.message_flow_media_tenant_ok(text) from public;
grant execute on function public.message_flow_media_tenant_ok(text) to authenticated;

drop policy if exists message_flow_media_select_member on storage.objects;
drop policy if exists message_flow_media_insert_member on storage.objects;
drop policy if exists message_flow_media_update_member on storage.objects;
drop policy if exists message_flow_media_delete_member on storage.objects;

create policy message_flow_media_select_member
  on storage.objects for select to authenticated
  using (
    bucket_id = 'message-flow-media'
    and public.message_flow_media_tenant_ok(name)
  );

create policy message_flow_media_insert_member
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'message-flow-media'
    and public.message_flow_media_tenant_ok(name)
  );

create policy message_flow_media_update_member
  on storage.objects for update to authenticated
  using (
    bucket_id = 'message-flow-media'
    and public.message_flow_media_tenant_ok(name)
  )
  with check (
    bucket_id = 'message-flow-media'
    and public.message_flow_media_tenant_ok(name)
  );

create policy message_flow_media_delete_member
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'message-flow-media'
    and public.message_flow_media_tenant_ok(name)
  );
