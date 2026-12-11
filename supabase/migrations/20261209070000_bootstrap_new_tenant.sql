-- Bootstrap atómico de tenant al registrarse.
-- Evita el chicken-egg RLS: businesses exige is_org_member, pero la primera
-- membresía aún no existe; pipelines/stages exigen is_business_member.
-- SECURITY DEFINER corre como dueño de la función (bypass RLS) con checks
-- explícitos de rol. Solo service_role o el propio authenticated user.
-- NOTE: Apply only with explicit authorization (see .cursor/rules).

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
  v_stage_names text[] := array['Nuevo', 'Contactado', 'Negociación', 'Ganado', 'Perdido'];
  v_stage_name text;
  v_position integer;
begin
  if p_auth_user_id is null then
    raise exception 'bootstrap_new_tenant: p_auth_user_id is required';
  end if;
  if nullif(trim(p_organization_name), '') is null
     or nullif(trim(p_business_name), '') is null then
    raise exception 'bootstrap_new_tenant: organization and business names are required';
  end if;

  -- Caller must be service_role, or authenticated matching the new auth user.
  if v_role = 'service_role' then
    null;
  elsif v_role = 'authenticated' and auth.uid() is not distinct from p_auth_user_id then
    null;
  else
    raise exception 'bootstrap_new_tenant: forbidden for role %', v_role;
  end if;

  -- Auth user must exist (FK would fail anyway; clearer message).
  if not exists (select 1 from auth.users u where u.id = p_auth_user_id) then
    raise exception 'bootstrap_new_tenant: auth user % not found', p_auth_user_id;
  end if;

  -- Idempotent: if membership already exists, return the first one (no duplicate tenant).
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

  v_position := 0;
  foreach v_stage_name in array v_stage_names
  loop
    insert into public.pipeline_stages (
      organization_id,
      business_id,
      pipeline_id,
      name,
      position
    )
    values (
      v_org_id,
      v_biz_id,
      v_pipeline_id,
      v_stage_name,
      v_position
    );
    v_position := v_position + 1;
  end loop;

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

revoke all on function public.bootstrap_new_tenant(uuid, text, text, text, text) from public;
grant execute on function public.bootstrap_new_tenant(uuid, text, text, text, text) to service_role;
grant execute on function public.bootstrap_new_tenant(uuid, text, text, text, text) to authenticated;

comment on function public.bootstrap_new_tenant(uuid, text, text, text, text) is
  'Atomic tenant bootstrap for signup: org + business + admin membership + default pipeline/stages. SECURITY DEFINER; callable by service_role or the matching authenticated user.';
