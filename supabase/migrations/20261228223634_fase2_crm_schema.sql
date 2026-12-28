-- Fase 2: esquema completo del CRM de Amango
-- Canales WhatsApp, contactos, conversaciones, mensajes, notas, catálogo,
-- zonas de domicilio, pipeline de pedidos, webhooks y suscripciones push.
-- RLS activo en TODAS las tablas.

-- ===========================================================================
-- 1. Tipos enumerados
-- ===========================================================================
create type public.channel_platform as enum ('whatsapp');
create type public.channel_status as enum ('pending', 'connected', 'disconnected');
create type public.conversation_status as enum ('open', 'pending', 'closed');
create type public.message_direction as enum ('in', 'out');
create type public.message_sender_type as enum ('contact', 'staff', 'system');
create type public.pipeline_stage_kind as enum ('open', 'won', 'lost');
create type public.fulfillment_type as enum ('delivery', 'pickup');
create type public.payment_method_type as enum (
  'nequi',
  'daviplata',
  'bancolombia',
  'cash',
  'payment_link'
);
create type public.payment_status_type as enum ('pending', 'paid');

-- Secuencia legible para códigos de pedido (A-0001, A-0002...)
create sequence public.order_code_seq start 1;

-- ===========================================================================
-- 2. Tablas
-- ===========================================================================

-- Canales (solo WhatsApp, uno por sede)
create table public.channels (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  platform public.channel_platform not null default 'whatsapp',
  display_name text not null,
  phone text not null,
  zernio_account_id text unique,
  status public.channel_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (location_id, phone)
);

create index channels_location_id_idx on public.channels (location_id);

create trigger channels_set_updated_at
  before update on public.channels
  for each row execute function public.set_updated_at();

-- Zonas de domicilio y tarifas por sede (COP)
create table public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  name text not null,
  fee integer not null default 0 check (fee >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (location_id, name)
);

create index delivery_zones_location_id_idx on public.delivery_zones (location_id);

create trigger delivery_zones_set_updated_at
  before update on public.delivery_zones
  for each row execute function public.set_updated_at();

-- Contactos (únicos por sede + teléfono)
create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  full_name text not null default '',
  phone text not null,
  tags text[] not null default '{}',
  default_address text,
  default_zone_id uuid references public.delivery_zones (id) on delete set null,
  first_seen_at timestamptz not null default now(),
  last_message_at timestamptz,
  orders_count integer not null default 0 check (orders_count >= 0),
  total_spent integer not null default 0 check (total_spent >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (location_id, phone)
);

create index contacts_location_last_msg_idx
  on public.contacts (location_id, last_message_at desc nulls last);

create trigger contacts_set_updated_at
  before update on public.contacts
  for each row execute function public.set_updated_at();

-- Conversaciones de WhatsApp
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  channel_id uuid not null references public.channels (id) on delete restrict,
  zernio_conversation_id text unique,
  status public.conversation_status not null default 'open',
  assigned_to uuid references public.profiles (id) on delete set null,
  unread_count integer not null default 0 check (unread_count >= 0),
  last_message_at timestamptz not null default now(),
  last_message_preview text not null default '',
  first_inbound_at timestamptz,
  first_response_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index conversations_location_last_msg_idx
  on public.conversations (location_id, last_message_at desc);
create index conversations_contact_id_idx on public.conversations (contact_id);
create index conversations_status_idx on public.conversations (status);

create trigger conversations_set_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

-- Mensajes
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  location_id uuid not null references public.locations (id) on delete cascade,
  direction public.message_direction not null,
  sender_type public.message_sender_type not null,
  sender_profile_id uuid references public.profiles (id) on delete set null,
  body text not null default '',
  media jsonb not null default '[]'::jsonb,
  zernio_message_id text unique,
  status text not null default 'sent',
  created_at timestamptz not null default now()
);

create index messages_conversation_created_idx
  on public.messages (conversation_id, created_at asc);
create index messages_location_id_idx on public.messages (location_id);

-- Notas internas sobre clientes
create table public.contact_notes (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.contacts (id) on delete cascade,
  location_id uuid not null references public.locations (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);

create index contact_notes_contact_idx
  on public.contact_notes (contact_id, created_at desc);

-- Categorías y catálogo de productos (menú Amango)
create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  emoji text not null default '🥭',
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger product_categories_set_updated_at
  before update on public.product_categories
  for each row execute function public.set_updated_at();

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.product_categories (id) on delete restrict,
  name text not null,
  description text,
  size text,
  price integer not null check (price >= 0),
  is_available boolean not null default true,
  image_url text,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index products_category_pos_idx on public.products (category_id, position);

create trigger products_set_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

-- Etapas del pipeline de pedidos
create table public.pipeline_stages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  position integer not null unique,
  kind public.pipeline_stage_kind not null default 'open',
  color text not null default '#377f4a'
);

-- Pedidos
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default '',
  contact_id uuid not null references public.contacts (id) on delete restrict,
  conversation_id uuid references public.conversations (id) on delete set null,
  location_id uuid not null references public.locations (id) on delete restrict,
  stage_id uuid not null references public.pipeline_stages (id) on delete restrict,
  assigned_to uuid references public.profiles (id) on delete set null,
  fulfillment public.fulfillment_type not null default 'delivery',
  address text,
  delivery_zone_id uuid references public.delivery_zones (id) on delete set null,
  delivery_fee integer not null default 0 check (delivery_fee >= 0),
  subtotal integer not null default 0 check (subtotal >= 0),
  total integer not null default 0 check (total >= 0),
  payment_method public.payment_method_type not null default 'nequi',
  payment_status public.payment_status_type not null default 'pending',
  notes text,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index orders_location_created_idx on public.orders (location_id, created_at desc);
create index orders_stage_id_idx on public.orders (stage_id);
create index orders_contact_id_idx on public.orders (contact_id);

create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

-- Ítems del pedido (guarda copia de nombre y precio al momento de vender)
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  location_id uuid not null references public.locations (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  product_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price integer not null check (unit_price >= 0),
  notes text,
  created_at timestamptz not null default now()
);

create index order_items_order_id_idx on public.order_items (order_id);

-- Historial de etapas del pedido (para métricas y trazabilidad)
create table public.order_stage_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  location_id uuid not null references public.locations (id) on delete cascade,
  from_stage_id uuid references public.pipeline_stages (id) on delete set null,
  to_stage_id uuid not null references public.pipeline_stages (id) on delete restrict,
  changed_by uuid references public.profiles (id) on delete set null,
  changed_at timestamptz not null default now()
);

create index order_stage_history_order_idx
  on public.order_stage_history (order_id, changed_at desc);

-- Eventos recibidos de Zernio (deduplicación y auditoría)
create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  zernio_event_id text not null unique,
  event_type text not null,
  payload jsonb not null,
  processed_at timestamptz,
  error text,
  created_at timestamptz not null default now()
);

create index webhook_events_created_idx on public.webhook_events (created_at desc);

-- Suscripciones Web Push por usuario
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create index push_subscriptions_profile_idx on public.push_subscriptions (profile_id);

-- ===========================================================================
-- 3. Triggers de negocio
-- ===========================================================================

-- Sincronizar conversación y contacto al insertar un mensaje
create or replace function public.handle_message_inserted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contact_id uuid;
begin
  update public.conversations c
  set
    last_message_at = greatest(c.last_message_at, new.created_at),
    last_message_preview = left(coalesce(new.body, ''), 140),
    unread_count = case
      when new.direction = 'in' then c.unread_count + 1
      else 0
    end,
    first_inbound_at = case
      when new.direction = 'in' and c.first_inbound_at is null then new.created_at
      else c.first_inbound_at
    end,
    first_response_at = case
      when new.direction = 'out'
        and c.first_inbound_at is not null
        and c.first_response_at is null
        then new.created_at
      else c.first_response_at
    end,
    status = case
      when new.direction = 'in' and c.status = 'closed' then 'open'::public.conversation_status
      else c.status
    end
  where c.id = new.conversation_id
  returning c.contact_id into v_contact_id;

  if v_contact_id is not null then
    update public.contacts
    set last_message_at = greatest(coalesce(last_message_at, new.created_at), new.created_at)
    where id = v_contact_id;
  end if;

  return new;
end;
$$;

create trigger messages_after_insert
  after insert on public.messages
  for each row execute function public.handle_message_inserted();

-- Código consecutivo, total y fecha de cierre en pedidos
create or replace function public.handle_order_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind public.pipeline_stage_kind;
begin
  if tg_op = 'INSERT' and (new.code is null or new.code = '') then
    new.code := 'A-' || lpad(nextval('public.order_code_seq')::text, 4, '0');
  end if;

  if new.fulfillment = 'pickup' then
    new.delivery_fee := 0;
    new.delivery_zone_id := null;
  end if;

  new.total := coalesce(new.subtotal, 0) + coalesce(new.delivery_fee, 0);

  select ps.kind into v_kind
  from public.pipeline_stages ps
  where ps.id = new.stage_id;

  if v_kind in ('won', 'lost') then
    new.closed_at := coalesce(new.closed_at, now());
  else
    new.closed_at := null;
  end if;

  return new;
end;
$$;

create trigger orders_before_write
  before insert or update on public.orders
  for each row execute function public.handle_order_before_write();

-- Recalcular métricas del contacto y registrar historial de etapas
create or replace function public.recalc_contact_order_stats(target_contact uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.contacts c
  set
    orders_count = coalesce(stats.cnt, 0),
    total_spent = coalesce(stats.spent, 0)
  from (
    select
      count(*) filter (where ps.kind = 'won')::integer as cnt,
      coalesce(sum(o.total) filter (where ps.kind = 'won'), 0)::integer as spent
    from public.orders o
    join public.pipeline_stages ps on ps.id = o.stage_id
    where o.contact_id = target_contact
  ) stats
  where c.id = target_contact;
$$;

create or replace function public.handle_order_after_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.order_stage_history (
      order_id, location_id, from_stage_id, to_stage_id, changed_by
    ) values (
      new.id, new.location_id, null, new.stage_id, (select auth.uid())
    );
    perform public.recalc_contact_order_stats(new.contact_id);
    return new;
  elsif tg_op = 'UPDATE' then
    if new.stage_id is distinct from old.stage_id then
      insert into public.order_stage_history (
        order_id, location_id, from_stage_id, to_stage_id, changed_by
      ) values (
        new.id, new.location_id, old.stage_id, new.stage_id, (select auth.uid())
      );
    end if;
    if new.stage_id is distinct from old.stage_id
      or new.total is distinct from old.total
      or new.contact_id is distinct from old.contact_id then
      perform public.recalc_contact_order_stats(new.contact_id);
      if new.contact_id is distinct from old.contact_id then
        perform public.recalc_contact_order_stats(old.contact_id);
      end if;
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    perform public.recalc_contact_order_stats(old.contact_id);
    return old;
  end if;
  return null;
end;
$$;

create trigger orders_after_write
  after insert or update of stage_id, total, contact_id or delete on public.orders
  for each row execute function public.handle_order_after_write();

-- Recalcular subtotal del pedido cuando cambian sus ítems
create or replace function public.handle_order_items_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id uuid;
  v_subtotal integer;
begin
  v_order_id := coalesce(new.order_id, old.order_id);

  select coalesce(sum(oi.quantity * oi.unit_price), 0)::integer
  into v_subtotal
  from public.order_items oi
  where oi.order_id = v_order_id;

  update public.orders
  set subtotal = v_subtotal
  where id = v_order_id;

  return coalesce(new, old);
end;
$$;

create trigger order_items_after_change
  after insert or update or delete on public.order_items
  for each row execute function public.handle_order_items_changed();

-- ===========================================================================
-- 4. Políticas RLS (todas las tablas protegidas)
-- ===========================================================================
alter table public.channels enable row level security;
alter table public.delivery_zones enable row level security;
alter table public.contacts enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.contact_notes enable row level security;
alter table public.product_categories enable row level security;
alter table public.products enable row level security;
alter table public.pipeline_stages enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_stage_history enable row level security;
alter table public.webhook_events enable row level security;
alter table public.push_subscriptions enable row level security;

-- channels
create policy "channels_select" on public.channels
  for select to authenticated
  using (public.can_access_location(location_id));
create policy "channels_admin_all" on public.channels
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- delivery_zones
create policy "delivery_zones_select" on public.delivery_zones
  for select to authenticated
  using (public.can_access_location(location_id));
create policy "delivery_zones_admin_write" on public.delivery_zones
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- contacts
create policy "contacts_location_access" on public.contacts
  for all to authenticated
  using (public.can_access_location(location_id))
  with check (public.can_access_location(location_id));

-- conversations
create policy "conversations_location_access" on public.conversations
  for all to authenticated
  using (public.can_access_location(location_id))
  with check (public.can_access_location(location_id));

-- messages
create policy "messages_location_access" on public.messages
  for all to authenticated
  using (public.can_access_location(location_id))
  with check (public.can_access_location(location_id));

-- contact_notes
create policy "contact_notes_location_access" on public.contact_notes
  for all to authenticated
  using (public.can_access_location(location_id))
  with check (public.can_access_location(location_id));

-- product_categories (lectura para cualquier usuario activo, escritura solo admin)
create policy "product_categories_select" on public.product_categories
  for select to authenticated
  using (public.current_user_role() is not null);
create policy "product_categories_admin_write" on public.product_categories
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- products
create policy "products_select" on public.products
  for select to authenticated
  using (public.current_user_role() is not null);
create policy "products_admin_write" on public.products
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- pipeline_stages
create policy "pipeline_stages_select" on public.pipeline_stages
  for select to authenticated
  using (public.current_user_role() is not null);
create policy "pipeline_stages_admin_write" on public.pipeline_stages
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- orders
create policy "orders_location_access" on public.orders
  for all to authenticated
  using (public.can_access_location(location_id))
  with check (public.can_access_location(location_id));

-- order_items
create policy "order_items_location_access" on public.order_items
  for all to authenticated
  using (public.can_access_location(location_id))
  with check (public.can_access_location(location_id));

-- order_stage_history
create policy "order_stage_history_select" on public.order_stage_history
  for select to authenticated
  using (public.can_access_location(location_id));
create policy "order_stage_history_insert" on public.order_stage_history
  for insert to authenticated
  with check (public.can_access_location(location_id));

-- webhook_events (solo lectura para dueños; escritura solo desde servidor con secret key)
create policy "webhook_events_admin_select" on public.webhook_events
  for select to authenticated
  using (public.is_admin());

-- push_subscriptions (cada usuario gestiona las suyas; admin puede ver todas)
create policy "push_subscriptions_own" on public.push_subscriptions
  for all to authenticated
  using (profile_id = (select auth.uid()) or public.is_admin())
  with check (profile_id = (select auth.uid()) or public.is_admin());

-- ===========================================================================
-- 5. Seed de referencia (canales, etapas, zonas de Barranquilla, menú Amango)
-- ===========================================================================

-- Canales WhatsApp (uno por sede)
insert into public.channels (location_id, platform, display_name, phone, status)
select id, 'whatsapp', 'WhatsApp ' || name, coalesce(phone, ''), 'pending'
from public.locations
on conflict do nothing;

-- Etapas del pipeline de pedidos
insert into public.pipeline_stages (slug, name, position, kind, color) values
  ('nuevo', 'Nuevo', 1, 'open', '#377f4a'),
  ('armando', 'Armando pedido', 2, 'open', '#5ab936'),
  ('esperando-pago', 'Esperando pago', 3, 'open', '#f59e0b'),
  ('preparacion', 'En preparación', 4, 'open', '#fcce06'),
  ('en-camino', 'En camino / Listo', 5, 'open', '#046c32'),
  ('entregado', 'Entregado', 6, 'won', '#22c55e'),
  ('cancelado', 'Cancelado', 7, 'lost', '#ef4444')
on conflict (slug) do nothing;

-- Zonas de domicilio iniciales por sede (editables por los dueños en Ajustes)
insert into public.delivery_zones (location_id, name, fee)
select l.id, z.name, z.fee
from public.locations l
cross join (
  values
    ('La Concepción / Alrededores', 4000),
    ('El Prado / Alto Prado', 5000),
    ('Riomar / Villa Country', 6000),
    ('Buenavista / Villa Santos', 7000),
    ('Boston / El Recreo / Recreo', 6000),
    ('Centro / Norte Histórico', 8000),
    ('Miramar / Alameda del Río', 9000)
) as z(name, fee)
on conflict (location_id, name) do nothing;

-- Categorías del menú Amango
insert into public.product_categories (slug, name, emoji, position) values
  ('mangoladas', 'Mangoladas', '🥭', 1),
  ('frappes', 'Chamoyadas y Frappes', '🍋', 2),
  ('mango-tiras', 'Mango en Tiras', '🔪', 3),
  ('combos', 'Combos', '🔥', 4),
  ('waffles', 'Waffles', '🧇', 5),
  ('sandwiches', 'Sándwiches', '🥪', 6),
  ('paletas-chamoy', 'Paletas y Chamoy', '🍡', 7)
on conflict (slug) do nothing;

-- Productos iniciales (referencia de amangocol.com, editables en Ajustes)
insert into public.products (category_id, name, description, size, price, position)
select c.id, p.name, p.description, p.size, p.price, p.position
from (
  values
    ('mangoladas', 'Mangolada Pequeña', 'Mango fresco en tiritas con limonada especial de la casa, sal, pimienta y limón.', '9 oz', 15000, 1),
    ('mangoladas', 'Mangolada Grande', 'Mango fresco en tiritas con limonada especial de la casa, sal, pimienta y limón.', '12 oz', 18000, 2),
    ('mangoladas', 'MangoManzana Grande', 'Mangolada tradicional coronada con manzana verde fresca.', '12 oz', 20500, 3),
    ('frappes', 'Chamoyada', 'Limonada de mango tipo frappé con salsa chamoy artesanal de tamarindo y tajín.', '12 oz', 24000, 1),
    ('frappes', 'Maracumango', 'Frappé cremoso de maracuyá y mango coronado con mango en cubos.', '12 oz', 17000, 2),
    ('frappes', 'Limonada Natural Frappé', 'Limonada natural bien fría tipo frappé.', '12 oz', 9500, 3),
    ('mango-tiras', 'Mango en Tiras Clásico', 'Solo mango en tiras con sal, pimienta y limón (sin base de limonada).', 'Personal', 16500, 1),
    ('combos', 'Combo Mangoladas x2', '2 Mangoladas con mango en tiras, sal, pimienta y limón.', 'Combo', 20000, 1),
    ('combos', 'Combo Frappes', '1 Chamoyada + 1 Maracumango.', 'Combo', 28000, 2),
    ('combos', 'Doble Maracumango', '2 Maracumangos coronados con mango.', 'Combo', 29000, 3),
    ('combos', 'Combo Amango Amigos', '2 Chamoyadas + 2 Maracumangos + 4 paletas de mango (2 con chamoy).', 'Familiar', 66000, 4),
    ('waffles', 'Waffle de Pollo con Tocineta', 'Waffle de sal con pollo desmechado, tocineta y queso.', 'Unidad', 32500, 1),
    ('waffles', 'Waffle de Frutas y Salsa', 'Waffle dulce con frutas frescas y salsa a elección.', 'Unidad', 20500, 2),
    ('sandwiches', 'Sándwich Sencillo', 'Jamón y queso fundido en pan artesanal.', 'Unidad', 20500, 1),
    ('sandwiches', 'Sándwich de Pollo', 'Pollo desmechado en salsa blanca, maíz tierno y queso.', 'Unidad', 26000, 2),
    ('sandwiches', 'Sándwich de Carne', 'Carne desmechada de la casa y queso fundido.', 'Unidad', 31500, 3),
    ('paletas-chamoy', 'Chamoleta (Paleta de Mango con Chamoy)', 'Paleta artesanal de mango bañada en salsa chamoy y tajín.', 'Unidad', 7500, 1),
    ('paletas-chamoy', 'Frasco Salsa Chamoy Artesanal', 'Nuestra salsa chamoy artesanal a base de tamarindo para llevar.', 'Frasco', 18000, 2)
) as p(cat_slug, name, description, size, price, position)
join public.product_categories c on c.slug = p.cat_slug;
