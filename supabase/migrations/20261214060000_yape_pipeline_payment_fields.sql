-- Embudo Yape (lentes / WhatsApp): etapas por defecto + campos de pago en leads.
-- Shalom: solo campos opcionales (guía / clave / tracking); sin integración worker.
-- NOTE: Apply only with explicit authorization (see .cursor/rules). Do not run against production from agents.

-- ---------------------------------------------------------------------------
-- leads: pago Yape + metadatos Shalom opcionales
-- ---------------------------------------------------------------------------
alter table public.leads
  add column if not exists deposit_amount numeric(14, 2),
  add column if not exists payment_status text,
  add column if not exists payment_proof_url text,
  add column if not exists shalom_guide text,
  add column if not exists shalom_key text,
  add column if not exists shalom_tracking text;

-- Default for existing rows + new inserts without explicit status.
update public.leads
set payment_status = 'pendiente_adelanto'
where payment_status is null;

alter table public.leads
  alter column payment_status set default 'pendiente_adelanto';

-- Drop prior check if re-applied; then enforce allowed statuses.
alter table public.leads
  drop constraint if exists leads_payment_status_check;

alter table public.leads
  add constraint leads_payment_status_check
  check (
    payment_status is null
    or payment_status in (
      'pendiente_adelanto',
      'adelanto_ok',
      'saldo_pendiente',
      'pagado'
    )
  );

alter table public.leads
  drop constraint if exists leads_deposit_amount_nonnegative;

alter table public.leads
  add constraint leads_deposit_amount_nonnegative
  check (deposit_amount is null or deposit_amount >= 0);

comment on column public.leads.deposit_amount is
  'Adelanto Yape (PEN). Saldo pendiente = amount - coalesce(deposit_amount, 0) en app.';
comment on column public.leads.payment_status is
  'pendiente_adelanto | adelanto_ok | saldo_pendiente | pagado';
comment on column public.leads.payment_proof_url is
  'URL texto del pantallazo de depósito (sin storage file en MVP).';
comment on column public.leads.shalom_guide is
  'Guía / orden Shalom (opcional; worker aparte).';
comment on column public.leads.shalom_key is
  'Clave de recojo Shalom (opcional).';
comment on column public.leads.shalom_tracking is
  'Tracking / código Shalom (opcional).';

-- RLS already covers leads (select/insert/update/delete member). New columns inherit.

-- ---------------------------------------------------------------------------
-- Default stage names (Yape / WhatsApp embudo)
-- ---------------------------------------------------------------------------
-- Lead → Adelanto pendiente → Adelanto OK → Enviado Shalom → Saldo pendiente → Entregado
-- (Perdido se conserva como etapa cerrada opcional si ya existía.)

create or replace function public.yape_default_stage_names()
returns text[]
language sql
immutable
as $$
  select array[
    'Lead',
    'Adelanto pendiente',
    'Adelanto OK',
    'Enviado Shalom',
    'Saldo pendiente',
    'Entregado'
  ]::text[];
$$;

revoke all on function public.yape_default_stage_names() from public;
grant execute on function public.yape_default_stage_names() to authenticated;
grant execute on function public.yape_default_stage_names() to service_role;

-- Ensure a pipeline has the Yape stage template (idempotent per pipeline).
-- Renames legacy bootstrap names when the target name is free; inserts missing.
create or replace function public.ensure_yape_pipeline_stages(
  p_organization_id uuid,
  p_business_id uuid,
  p_pipeline_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_names text[] := public.yape_default_stage_names();
  v_name text;
  v_position integer;
  v_legacy record;
begin
  if p_organization_id is null or p_business_id is null or p_pipeline_id is null then
    raise exception 'ensure_yape_pipeline_stages: ids required';
  end if;

  -- Legacy bootstrap → Yape (only when target name does not already exist).
  for v_legacy in
    select *
    from (
      values
        ('Nuevo', 'Lead'),
        ('Contactado', 'Adelanto pendiente'),
        ('Negociación', 'Adelanto OK'),
        ('Ganado', 'Entregado')
    ) as m(old_name, new_name)
  loop
    if exists (
      select 1
      from public.pipeline_stages s
      where s.pipeline_id = p_pipeline_id
        and s.name = v_legacy.old_name
    ) and not exists (
      select 1
      from public.pipeline_stages s
      where s.pipeline_id = p_pipeline_id
        and s.name = v_legacy.new_name
    ) then
      update public.pipeline_stages
      set name = v_legacy.new_name,
          updated_at = now()
      where pipeline_id = p_pipeline_id
        and name = v_legacy.old_name;
    end if;
  end loop;

  v_position := 0;
  foreach v_name in array v_names
  loop
    insert into public.pipeline_stages (
      organization_id,
      business_id,
      pipeline_id,
      name,
      position
    )
    values (
      p_organization_id,
      p_business_id,
      p_pipeline_id,
      v_name,
      v_position
    )
    on conflict (pipeline_id, name) do update
      set position = excluded.position,
          updated_at = now();

    v_position := v_position + 1;
  end loop;

  -- Keep optional "Perdido" after Entregado if present.
  update public.pipeline_stages
  set position = v_position,
      updated_at = now()
  where pipeline_id = p_pipeline_id
    and name = 'Perdido';
end;
$$;

revoke all on function public.ensure_yape_pipeline_stages(uuid, uuid, uuid) from public;
-- Internal helper: service_role + SECURITY DEFINER callers (bootstrap / apply wrapper).
grant execute on function public.ensure_yape_pipeline_stages(uuid, uuid, uuid) to service_role;

comment on function public.ensure_yape_pipeline_stages(uuid, uuid, uuid) is
  'Idempotent: renames legacy Ventas stages and upserts Yape WhatsApp funnel stages.';

-- Member-facing wrapper: apply template only if caller is business member.
create or replace function public.apply_yape_pipeline_template(p_pipeline_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid;
  v_biz uuid;
begin
  select p.organization_id, p.business_id
    into v_org, v_biz
  from public.pipelines p
  where p.id = p_pipeline_id;

  if v_org is null then
    raise exception 'apply_yape_pipeline_template: pipeline not found';
  end if;

  if not public.is_business_member(v_org, v_biz) then
    raise exception 'apply_yape_pipeline_template: forbidden';
  end if;

  perform public.ensure_yape_pipeline_stages(v_org, v_biz, p_pipeline_id);

  return jsonb_build_object(
    'pipeline_id', p_pipeline_id,
    'stages', public.yape_default_stage_names()
  );
end;
$$;

revoke all on function public.apply_yape_pipeline_template(uuid) from public;
grant execute on function public.apply_yape_pipeline_template(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Backfill existing pipelines (first pipeline per business)
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select distinct on (p.business_id)
      p.id as pipeline_id,
      p.organization_id,
      p.business_id
    from public.pipelines p
    order by p.business_id, p.created_at asc
  loop
    perform public.ensure_yape_pipeline_stages(
      r.organization_id,
      r.business_id,
      r.pipeline_id
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- bootstrap_new_tenant: seed Yape stages for new businesses
-- ---------------------------------------------------------------------------
create or replace function public.bootstrap_new_tenant(
  p_auth_user_id uuid,
  p_email text,
  p_full_name text,
  p_organization_name text,
  p_business_name text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text := coalesce(auth.role(), 'anon');
  v_org_id uuid;
  v_biz_id uuid;
  v_membership_id uuid;
  v_pipeline_id uuid;
  v_default_stage_id uuid;
begin
  if p_auth_user_id is null then
    raise exception 'bootstrap_new_tenant: p_auth_user_id is required';
  end if;
  if nullif(trim(p_organization_name), '') is null
     or nullif(trim(p_business_name), '') is null then
    raise exception 'bootstrap_new_tenant: organization and business names are required';
  end if;

  if v_role = 'service_role' then
    null;
  elsif v_role = 'authenticated' and auth.uid() is not distinct from p_auth_user_id then
    null;
  else
    raise exception 'bootstrap_new_tenant: forbidden for role %', v_role;
  end if;

  if not exists (select 1 from auth.users u where u.id = p_auth_user_id) then
    raise exception 'bootstrap_new_tenant: auth user % not found', p_auth_user_id;
  end if;

  select
    u.id,
    u.organization_id,
    u.business_id
  into
    v_membership_id,
    v_org_id,
    v_biz_id
  from public.users u
  where u.auth_user_id = p_auth_user_id
  order by u.created_at asc
  limit 1;

  if v_membership_id is not null then
    select p.id
      into v_pipeline_id
    from public.pipelines p
    where p.organization_id = v_org_id
      and p.business_id = v_biz_id
    order by p.created_at asc
    limit 1;

    if v_pipeline_id is not null then
      perform public.ensure_yape_pipeline_stages(v_org_id, v_biz_id, v_pipeline_id);
    end if;

    select s.id
      into v_default_stage_id
    from public.pipeline_stages s
    where s.organization_id = v_org_id
      and s.business_id = v_biz_id
      and (v_pipeline_id is null or s.pipeline_id = v_pipeline_id)
    order by s.position asc
    limit 1;

    return jsonb_build_object(
      'organization_id', v_org_id,
      'business_id', v_biz_id,
      'membership_id', v_membership_id,
      'pipeline_id', v_pipeline_id,
      'default_stage_id', v_default_stage_id,
      'idempotent', true
    );
  end if;

  insert into public.organizations (name)
  values (trim(p_organization_name))
  returning id into v_org_id;

  insert into public.businesses (organization_id, name)
  values (v_org_id, trim(p_business_name))
  returning id into v_biz_id;

  insert into public.users (
    auth_user_id,
    organization_id,
    business_id,
    role,
    full_name,
    email
  )
  values (
    p_auth_user_id,
    v_org_id,
    v_biz_id,
    'admin',
    nullif(trim(p_full_name), ''),
    nullif(trim(p_email), '')
  )
  returning id into v_membership_id;

  insert into public.pipelines (organization_id, business_id, name)
  values (v_org_id, v_biz_id, 'Ventas')
  returning id into v_pipeline_id;

  perform public.ensure_yape_pipeline_stages(v_org_id, v_biz_id, v_pipeline_id);

  select s.id
    into v_default_stage_id
  from public.pipeline_stages s
  where s.pipeline_id = v_pipeline_id
  order by s.position asc
  limit 1;

  return jsonb_build_object(
    'organization_id', v_org_id,
    'business_id', v_biz_id,
    'membership_id', v_membership_id,
    'pipeline_id', v_pipeline_id,
    'default_stage_id', v_default_stage_id,
    'idempotent', false
  );
end;
$$;

comment on function public.bootstrap_new_tenant(uuid, text, text, text, text) is
  'Atomic tenant bootstrap: org + business + admin + Ventas pipeline with Yape stages. SECURITY DEFINER.';
