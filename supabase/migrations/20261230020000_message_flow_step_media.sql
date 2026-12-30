-- Varios archivos (imagen o video) por paso de flujo.
-- Conserva media_kind / media_path / media_mime en el paso como primer archivo
-- (compatibilidad). El orden de envío vive en message_flow_step_media.position.
-- NOTE: Apply only with explicit authorization (see .cursor/rules). Do not run against production from agents.

create table if not exists public.message_flow_step_media (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  flow_id uuid not null references public.message_flows (id) on delete cascade,
  step_id uuid not null references public.message_flow_steps (id) on delete cascade,
  position integer not null default 0,
  media_kind text not null,
  media_path text not null,
  media_mime text,
  created_at timestamptz not null default now(),
  constraint message_flow_step_media_business_belongs_to_org
    foreign key (organization_id, business_id)
    references public.businesses (organization_id, id),
  constraint message_flow_step_media_kind_check
    check (media_kind in ('image', 'video')),
  constraint message_flow_step_media_path_not_blank
    check (length(trim(media_path)) > 0),
  constraint message_flow_step_media_step_position_unique
    unique (step_id, position)
);

create index if not exists message_flow_step_media_step_position_idx
  on public.message_flow_step_media (step_id, position);

create index if not exists message_flow_step_media_flow_idx
  on public.message_flow_step_media (flow_id, step_id, position);

create index if not exists message_flow_step_media_organization_business_idx
  on public.message_flow_step_media (organization_id, business_id);

alter table public.message_flow_step_media enable row level security;

drop policy if exists message_flow_step_media_select_member on public.message_flow_step_media;
drop policy if exists message_flow_step_media_insert_member on public.message_flow_step_media;
drop policy if exists message_flow_step_media_update_member on public.message_flow_step_media;
drop policy if exists message_flow_step_media_delete_member on public.message_flow_step_media;

create policy message_flow_step_media_select_member
  on public.message_flow_step_media for select to authenticated
  using (public.is_business_member(organization_id, business_id));
create policy message_flow_step_media_insert_member
  on public.message_flow_step_media for insert to authenticated
  with check (public.is_business_member(organization_id, business_id));
create policy message_flow_step_media_update_member
  on public.message_flow_step_media for update to authenticated
  using (public.is_business_member(organization_id, business_id))
  with check (public.is_business_member(organization_id, business_id));
create policy message_flow_step_media_delete_member
  on public.message_flow_step_media for delete to authenticated
  using (public.is_business_member(organization_id, business_id));

-- Pasos que ya tenían un archivo: copiarlo como posición 0.
insert into public.message_flow_step_media (
  organization_id,
  business_id,
  flow_id,
  step_id,
  position,
  media_kind,
  media_path,
  media_mime
)
select
  s.organization_id,
  s.business_id,
  s.flow_id,
  s.id,
  0,
  s.media_kind,
  s.media_path,
  s.media_mime
from public.message_flow_steps s
where s.media_path is not null
  and s.media_kind is not null
  and not exists (
    select 1
    from public.message_flow_step_media m
    where m.step_id = s.id
  );
