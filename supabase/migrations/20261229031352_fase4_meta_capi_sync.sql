-- Fase 4: sincronización web amangocol.com + CRM + Meta Conversions API (CAPI)
-- Guarda la atribución del navegador (_fbp, _fbc, IP, User-Agent, orderId) cuando el
-- cliente arma su pedido en la web, y registra el envío real del evento Purchase a Meta
-- solo cuando el equipo confirma la venta en el CRM y vence la ventana de 5 minutos.

create type public.meta_purchase_status as enum (
  'none',
  'pending',
  'sending',
  'sent',
  'failed'
);

-- Atribución de pedidos iniciados en amangocol.com
create table public.web_order_attributions (
  id uuid primary key default gen_random_uuid(),
  order_ref text not null unique,
  location_id uuid not null references public.locations (id) on delete cascade,
  contact_id uuid references public.contacts (id) on delete set null,
  phone text not null,
  client_name text,
  fbp text,
  fbc text,
  client_ip_address text,
  client_user_agent text,
  event_source_url text,
  items jsonb not null default '[]'::jsonb,
  subtotal integer not null default 0 check (subtotal >= 0),
  delivery_fee integer not null default 0 check (delivery_fee >= 0),
  total integer not null default 0 check (total >= 0),
  barrio text,
  address text,
  payment_method text,
  matched_order_id uuid references public.orders (id) on delete set null,
  created_at timestamptz not null default now()
);

create index web_order_attributions_lookup_idx
  on public.web_order_attributions (location_id, phone, created_at desc);

alter table public.web_order_attributions enable row level security;

create policy "web_order_attributions_select" on public.web_order_attributions
  for select to authenticated
  using (public.can_access_location(location_id));

create policy "web_order_attributions_update" on public.web_order_attributions
  for update to authenticated
  using (public.can_access_location(location_id))
  with check (public.can_access_location(location_id));

-- Campos de trazabilidad Meta CAPI en orders
alter table public.orders
  add column if not exists attribution_id uuid references public.web_order_attributions (id) on delete set null,
  add column if not exists meta_event_id text,
  add column if not exists meta_purchase_status public.meta_purchase_status not null default 'none',
  add column if not exists meta_purchase_eligible_at timestamptz,
  add column if not exists meta_purchase_sent_at timestamptz,
  add column if not exists meta_purchase_response jsonb,
  add column if not exists meta_purchase_error text;

create index if not exists orders_meta_pending_idx
  on public.orders (meta_purchase_status, meta_purchase_eligible_at)
  where meta_purchase_status = 'pending';
