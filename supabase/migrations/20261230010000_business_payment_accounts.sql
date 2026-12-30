-- Datos de pago del negocio (Yape, BCP, Banco de la Nación) para el adelanto.
-- Dante los carga en el CRM. El código no trae números ni nombres de pago.
-- NOTE: Apply only with explicit authorization (see .cursor/rules). Do not run against production from agents.

create table if not exists public.business_payment_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  method text not null,
  holder_name text,
  account_number text,
  cci text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint business_payment_accounts_business_belongs_to_org
    foreign key (organization_id, business_id)
    references public.businesses (organization_id, id),
  constraint business_payment_accounts_method_check
    check (method in ('yape', 'bcp', 'banco_nacion')),
  unique (business_id, method)
);

create index if not exists business_payment_accounts_organization_business_idx
  on public.business_payment_accounts (organization_id, business_id);

comment on table public.business_payment_accounts is
  'Cuentas de cobro del negocio. Los valores los escribe el equipo en el CRM; no se registran en logs.';

alter table public.business_payment_accounts enable row level security;

drop policy if exists business_payment_accounts_select_member on public.business_payment_accounts;
drop policy if exists business_payment_accounts_insert_member on public.business_payment_accounts;
drop policy if exists business_payment_accounts_update_member on public.business_payment_accounts;
drop policy if exists business_payment_accounts_delete_member on public.business_payment_accounts;

create policy business_payment_accounts_select_member
  on public.business_payment_accounts for select to authenticated
  using (public.is_business_member(organization_id, business_id));
create policy business_payment_accounts_insert_member
  on public.business_payment_accounts for insert to authenticated
  with check (public.is_business_member(organization_id, business_id));
create policy business_payment_accounts_update_member
  on public.business_payment_accounts for update to authenticated
  using (public.is_business_member(organization_id, business_id))
  with check (public.is_business_member(organization_id, business_id));
create policy business_payment_accounts_delete_member
  on public.business_payment_accounts for delete to authenticated
  using (public.is_business_member(organization_id, business_id));
