-- Jobs Shalom browser worker (Playwright) + eventos.
-- Alineado con gestinexo-shalom-worker: claim_shalom_browser_jobs,
-- complete_shalom_browser_job, tabla shalom_browser_job_events.
-- Proyecto Supabase CRM: zmjszyfxitcdoxdmvtwh
-- NOTE: Apply only with explicit authorization. Do not run against production from agents.

-- ---------------------------------------------------------------------------
-- shalom_browser_jobs
-- ---------------------------------------------------------------------------
create table if not exists public.shalom_browser_jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete cascade,
  business_id uuid references public.businesses (id) on delete cascade,
  lead_id uuid references public.leads (id) on delete set null,
  job_type text not null
    check (job_type in ('CREATE_SHIPMENT', 'TRACK_SHIPMENT')),
  status text not null default 'PENDING'
    check (status in ('PENDING', 'CLAIMED', 'SUCCEEDED', 'FAILED')),
  payload jsonb not null default '{}'::jsonb,
  result jsonb not null default '{}'::jsonb,
  error text,
  worker_id text,
  claimed_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Extiende schema si la tabla ya existía (p.ej. creada a mano para el worker).
alter table public.shalom_browser_jobs
  add column if not exists organization_id uuid references public.organizations (id) on delete cascade,
  add column if not exists business_id uuid references public.businesses (id) on delete cascade,
  add column if not exists lead_id uuid references public.leads (id) on delete set null,
  add column if not exists job_type text,
  add column if not exists status text,
  add column if not exists payload jsonb,
  add column if not exists result jsonb,
  add column if not exists error text,
  add column if not exists worker_id text,
  add column if not exists claimed_at timestamptz,
  add column if not exists completed_at timestamptz,
  add column if not exists created_at timestamptz,
  add column if not exists updated_at timestamptz;

-- Defaults / not-null seguros en re-aplicación.
update public.shalom_browser_jobs
set
  job_type = coalesce(nullif(trim(job_type), ''), 'CREATE_SHIPMENT'),
  status = coalesce(nullif(trim(status), ''), 'PENDING'),
  payload = coalesce(payload, '{}'::jsonb),
  result = coalesce(result, '{}'::jsonb),
  created_at = coalesce(created_at, now()),
  updated_at = coalesce(updated_at, now())
where true;

alter table public.shalom_browser_jobs
  alter column job_type set default 'CREATE_SHIPMENT',
  alter column status set default 'PENDING',
  alter column payload set default '{}'::jsonb,
  alter column result set default '{}'::jsonb,
  alter column created_at set default now(),
  alter column updated_at set default now();

alter table public.shalom_browser_jobs
  alter column job_type set not null,
  alter column status set not null,
  alter column payload set not null,
  alter column result set not null,
  alter column created_at set not null,
  alter column updated_at set not null;

-- Constraints idempotentes (drop + add).
alter table public.shalom_browser_jobs
  drop constraint if exists shalom_browser_jobs_job_type_check;
alter table public.shalom_browser_jobs
  add constraint shalom_browser_jobs_job_type_check
  check (job_type in ('CREATE_SHIPMENT', 'TRACK_SHIPMENT'));

alter table public.shalom_browser_jobs
  drop constraint if exists shalom_browser_jobs_status_check;
alter table public.shalom_browser_jobs
  add constraint shalom_browser_jobs_status_check
  check (status in ('PENDING', 'CLAIMED', 'SUCCEEDED', 'FAILED'));

alter table public.shalom_browser_jobs
  drop constraint if exists shalom_browser_jobs_business_belongs_to_org;
alter table public.shalom_browser_jobs
  add constraint shalom_browser_jobs_business_belongs_to_org
  foreign key (organization_id, business_id)
  references public.businesses (organization_id, id);

create index if not exists shalom_browser_jobs_status_created_idx
  on public.shalom_browser_jobs (status, created_at);
create index if not exists shalom_browser_jobs_lead_id_idx
  on public.shalom_browser_jobs (lead_id);
create index if not exists shalom_browser_jobs_org_biz_idx
  on public.shalom_browser_jobs (organization_id, business_id);

comment on table public.shalom_browser_jobs is
  'Cola de jobs para gestinexo-shalom-worker (Playwright). claim/complete vía RPC service_role.';
comment on column public.shalom_browser_jobs.payload is
  'Payload CREATE_SHIPMENT: origin, destination, recipient_phone, recipient_document, merchandise, quantity, insurance, grr, confirm, …';
comment on column public.shalom_browser_jobs.status is
  'PENDING | CLAIMED | SUCCEEDED | FAILED';

-- ---------------------------------------------------------------------------
-- shalom_browser_job_events (logs del worker)
-- ---------------------------------------------------------------------------
create table if not exists public.shalom_browser_job_events (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.shalom_browser_jobs (id) on delete cascade,
  event_type text not null,
  message text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.shalom_browser_job_events
  add column if not exists job_id uuid,
  add column if not exists event_type text,
  add column if not exists message text,
  add column if not exists metadata jsonb,
  add column if not exists created_at timestamptz;

update public.shalom_browser_job_events
set
  message = coalesce(message, ''),
  metadata = coalesce(metadata, '{}'::jsonb),
  created_at = coalesce(created_at, now())
where true;

alter table public.shalom_browser_job_events
  alter column message set default '',
  alter column metadata set default '{}'::jsonb,
  alter column created_at set default now();

create index if not exists shalom_browser_job_events_job_id_idx
  on public.shalom_browser_job_events (job_id, created_at);

comment on table public.shalom_browser_job_events is
  'Eventos del worker (STARTED, FILE_UPLOADED, SUCCEEDED, ERROR, …). Insert service_role.';

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.shalom_browser_jobs enable row level security;
alter table public.shalom_browser_job_events enable row level security;

drop policy if exists shalom_browser_jobs_select_member on public.shalom_browser_jobs;
create policy shalom_browser_jobs_select_member
  on public.shalom_browser_jobs
  for select
  to authenticated
  using (
    organization_id is not null
    and business_id is not null
    and public.is_business_member(organization_id, business_id)
  );

drop policy if exists shalom_browser_jobs_insert_member on public.shalom_browser_jobs;
create policy shalom_browser_jobs_insert_member
  on public.shalom_browser_jobs
  for insert
  to authenticated
  with check (
    organization_id is not null
    and business_id is not null
    and public.is_business_member(organization_id, business_id)
    and status = 'PENDING'
    and job_type in ('CREATE_SHIPMENT', 'TRACK_SHIPMENT')
  );

-- Members do not update/delete jobs (worker owns lifecycle via SECURITY DEFINER RPCs).
drop policy if exists shalom_browser_jobs_update_member on public.shalom_browser_jobs;
drop policy if exists shalom_browser_jobs_delete_member on public.shalom_browser_jobs;

drop policy if exists shalom_browser_job_events_select_member on public.shalom_browser_job_events;
create policy shalom_browser_job_events_select_member
  on public.shalom_browser_job_events
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.shalom_browser_jobs j
      where j.id = job_id
        and j.organization_id is not null
        and j.business_id is not null
        and public.is_business_member(j.organization_id, j.business_id)
    )
  );

-- ---------------------------------------------------------------------------
-- claim_shalom_browser_jobs — worker loop (service_role)
-- ---------------------------------------------------------------------------
create or replace function public.claim_shalom_browser_jobs(
  p_worker_id text,
  p_limit integer default 1
)
returns setof public.shalom_browser_jobs
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 1), 10));
begin
  if nullif(trim(coalesce(p_worker_id, '')), '') is null then
    raise exception 'claim_shalom_browser_jobs: p_worker_id required';
  end if;

  return query
  with picked as (
    select j.id
    from public.shalom_browser_jobs j
    where j.status = 'PENDING'
    order by j.created_at asc
    for update skip locked
    limit v_limit
  )
  update public.shalom_browser_jobs j
  set
    status = 'CLAIMED',
    worker_id = trim(p_worker_id),
    claimed_at = now(),
    updated_at = now()
  from picked
  where j.id = picked.id
  returning j.*;
end;
$$;

revoke all on function public.claim_shalom_browser_jobs(text, integer) from public;
grant execute on function public.claim_shalom_browser_jobs(text, integer) to service_role;

comment on function public.claim_shalom_browser_jobs(text, integer) is
  'Worker: reclama jobs PENDING → CLAIMED (SKIP LOCKED). Solo service_role.';

-- ---------------------------------------------------------------------------
-- complete_shalom_browser_job — worker finish (service_role)
-- ---------------------------------------------------------------------------
create or replace function public.complete_shalom_browser_job(
  p_job_id uuid,
  p_success boolean,
  p_result jsonb default '{}'::jsonb,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_job_id is null then
    raise exception 'complete_shalom_browser_job: p_job_id required';
  end if;

  update public.shalom_browser_jobs
  set
    status = case when coalesce(p_success, false) then 'SUCCEEDED' else 'FAILED' end,
    result = coalesce(p_result, '{}'::jsonb),
    error = case
      when coalesce(p_success, false) then null
      else left(coalesce(p_error, 'unknown error'), 2000)
    end,
    completed_at = now(),
    updated_at = now()
  where id = p_job_id;

  if not found then
    raise exception 'complete_shalom_browser_job: job % not found', p_job_id;
  end if;
end;
$$;

revoke all on function public.complete_shalom_browser_job(uuid, boolean, jsonb, text) from public;
grant execute on function public.complete_shalom_browser_job(uuid, boolean, jsonb, text) to service_role;

comment on function public.complete_shalom_browser_job(uuid, boolean, jsonb, text) is
  'Worker: marca job SUCCEEDED/FAILED + result/error. Solo service_role.';
