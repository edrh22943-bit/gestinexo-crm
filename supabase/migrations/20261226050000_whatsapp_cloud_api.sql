-- WhatsApp Cloud API: conexión por negocio, conversaciones y mensajes.
-- is_active en message_flows: un flujo activo por negocio para auto-respuesta.
-- NOTE: Apply only with explicit authorization (see .cursor/rules). Do not run against production from agents.

-- ---------------------------------------------------------------------------
-- message_flows.is_active (auto-respuesta al llegar un mensaje)
-- ---------------------------------------------------------------------------
alter table public.message_flows
  add column if not exists is_active boolean not null default false;

create unique index if not exists message_flows_one_active_per_business_idx
  on public.message_flows (business_id)
  where is_active;

-- ---------------------------------------------------------------------------
-- whatsapp_connections (número Cloud API ↔ negocio)
-- ---------------------------------------------------------------------------
create table if not exists public.whatsapp_connections (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  phone_number_id text not null,
  display_phone_number text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint whatsapp_connections_business_belongs_to_org
    foreign key (organization_id, business_id)
    references public.businesses (organization_id, id),
  constraint whatsapp_connections_phone_number_id_not_blank
    check (length(trim(phone_number_id)) > 0),
  constraint whatsapp_connections_phone_number_id_unique unique (phone_number_id),
  constraint whatsapp_connections_business_unique unique (business_id)
);

create index if not exists whatsapp_connections_organization_business_idx
  on public.whatsapp_connections (organization_id, business_id);

-- ---------------------------------------------------------------------------
-- whatsapp_conversations
-- ---------------------------------------------------------------------------
create table if not exists public.whatsapp_conversations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  contact_id uuid references public.contacts (id) on delete set null,
  customer_wa_id text not null,
  customer_phone_e164 text,
  customer_name text,
  active_flow_id uuid references public.message_flows (id) on delete set null,
  next_flow_step_index integer not null default 0,
  last_message_at timestamptz,
  last_message_preview text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint whatsapp_conversations_business_belongs_to_org
    foreign key (organization_id, business_id)
    references public.businesses (organization_id, id),
  constraint whatsapp_conversations_customer_wa_id_not_blank
    check (length(trim(customer_wa_id)) > 0),
  constraint whatsapp_conversations_next_step_non_negative
    check (next_flow_step_index >= 0),
  constraint whatsapp_conversations_business_customer_unique
    unique (business_id, customer_wa_id)
);

create index if not exists whatsapp_conversations_organization_business_idx
  on public.whatsapp_conversations (organization_id, business_id);

create index if not exists whatsapp_conversations_last_message_idx
  on public.whatsapp_conversations (business_id, last_message_at desc);

-- ---------------------------------------------------------------------------
-- whatsapp_messages (idempotencia por provider_message_id / wamid)
-- ---------------------------------------------------------------------------
create table if not exists public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  conversation_id uuid not null references public.whatsapp_conversations (id) on delete cascade,
  contact_id uuid references public.contacts (id) on delete set null,
  direction text not null,
  provider_message_id text,
  message_type text not null default 'text',
  body_text text,
  status text not null default 'received',
  error_message text,
  created_at timestamptz not null default now(),
  constraint whatsapp_messages_business_belongs_to_org
    foreign key (organization_id, business_id)
    references public.businesses (organization_id, id),
  constraint whatsapp_messages_direction_check
    check (direction in ('inbound', 'outbound')),
  constraint whatsapp_messages_status_check
    check (status in ('received', 'sent', 'delivered', 'read', 'failed'))
);

create index if not exists whatsapp_messages_conversation_created_idx
  on public.whatsapp_messages (conversation_id, created_at);

create index if not exists whatsapp_messages_organization_business_idx
  on public.whatsapp_messages (organization_id, business_id);

create unique index if not exists whatsapp_messages_provider_message_id_uidx
  on public.whatsapp_messages (provider_message_id)
  where provider_message_id is not null;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.whatsapp_connections enable row level security;
alter table public.whatsapp_conversations enable row level security;
alter table public.whatsapp_messages enable row level security;

drop policy if exists whatsapp_connections_select_member on public.whatsapp_connections;
drop policy if exists whatsapp_connections_insert_member on public.whatsapp_connections;
drop policy if exists whatsapp_connections_update_member on public.whatsapp_connections;
drop policy if exists whatsapp_connections_delete_member on public.whatsapp_connections;

create policy whatsapp_connections_select_member
  on public.whatsapp_connections for select to authenticated
  using (public.is_business_member(organization_id, business_id));
create policy whatsapp_connections_insert_member
  on public.whatsapp_connections for insert to authenticated
  with check (public.is_business_member(organization_id, business_id));
create policy whatsapp_connections_update_member
  on public.whatsapp_connections for update to authenticated
  using (public.is_business_member(organization_id, business_id))
  with check (public.is_business_member(organization_id, business_id));
create policy whatsapp_connections_delete_member
  on public.whatsapp_connections for delete to authenticated
  using (public.is_business_member(organization_id, business_id));

drop policy if exists whatsapp_conversations_select_member on public.whatsapp_conversations;
drop policy if exists whatsapp_conversations_insert_member on public.whatsapp_conversations;
drop policy if exists whatsapp_conversations_update_member on public.whatsapp_conversations;
drop policy if exists whatsapp_conversations_delete_member on public.whatsapp_conversations;

create policy whatsapp_conversations_select_member
  on public.whatsapp_conversations for select to authenticated
  using (public.is_business_member(organization_id, business_id));
create policy whatsapp_conversations_insert_member
  on public.whatsapp_conversations for insert to authenticated
  with check (public.is_business_member(organization_id, business_id));
create policy whatsapp_conversations_update_member
  on public.whatsapp_conversations for update to authenticated
  using (public.is_business_member(organization_id, business_id))
  with check (public.is_business_member(organization_id, business_id));
create policy whatsapp_conversations_delete_member
  on public.whatsapp_conversations for delete to authenticated
  using (public.is_business_member(organization_id, business_id));

drop policy if exists whatsapp_messages_select_member on public.whatsapp_messages;
drop policy if exists whatsapp_messages_insert_member on public.whatsapp_messages;
drop policy if exists whatsapp_messages_update_member on public.whatsapp_messages;
drop policy if exists whatsapp_messages_delete_member on public.whatsapp_messages;

create policy whatsapp_messages_select_member
  on public.whatsapp_messages for select to authenticated
  using (public.is_business_member(organization_id, business_id));
create policy whatsapp_messages_insert_member
  on public.whatsapp_messages for insert to authenticated
  with check (public.is_business_member(organization_id, business_id));
create policy whatsapp_messages_update_member
  on public.whatsapp_messages for update to authenticated
  using (public.is_business_member(organization_id, business_id))
  with check (public.is_business_member(organization_id, business_id));
create policy whatsapp_messages_delete_member
  on public.whatsapp_messages for delete to authenticated
  using (public.is_business_member(organization_id, business_id));
