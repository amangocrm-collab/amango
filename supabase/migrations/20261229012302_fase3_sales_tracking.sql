-- Fase 3: control de venta por chat (Venta / No venta), ventana de 5 min para deshacer
-- y almacenamiento del pedido detectado automáticamente desde WhatsApp.

create type public.conversation_sale_status as enum ('pending', 'sold', 'not_sold');

alter table public.conversations
  add column if not exists sale_status public.conversation_sale_status not null default 'pending',
  add column if not exists sale_marked_at timestamptz,
  add column if not exists sale_marked_by uuid references public.profiles (id) on delete set null,
  add column if not exists sale_order_id uuid references public.orders (id) on delete set null,
  add column if not exists sale_prev_stage_id uuid references public.pipeline_stages (id) on delete set null,
  add column if not exists sale_order_created boolean not null default false,
  add column if not exists parsed_order jsonb;

create index if not exists conversations_sale_status_idx
  on public.conversations (location_id, sale_status);

-- Si llega un mensaje NUEVO del cliente después de que una venta anterior ya venció
-- sus 5 minutos de bloqueo, reiniciamos el estado de venta del chat a 'pending'
-- para que el equipo pueda registrar la nueva compra (sumando +1 al cliente).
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
    end,
    sale_status = case
      when new.direction = 'in'
        and c.sale_status = 'sold'
        and c.sale_marked_at is not null
        and c.sale_marked_at < (now() - interval '5 minutes')
        then 'pending'::public.conversation_sale_status
      else c.sale_status
    end,
    sale_marked_at = case
      when new.direction = 'in'
        and c.sale_status = 'sold'
        and c.sale_marked_at is not null
        and c.sale_marked_at < (now() - interval '5 minutes')
        then null
      else c.sale_marked_at
    end,
    sale_order_id = case
      when new.direction = 'in'
        and c.sale_status = 'sold'
        and c.sale_marked_at is not null
        and c.sale_marked_at < (now() - interval '5 minutes')
        then null
      else c.sale_order_id
    end,
    sale_prev_stage_id = case
      when new.direction = 'in'
        and c.sale_status = 'sold'
        and c.sale_marked_at is not null
        and c.sale_marked_at < (now() - interval '5 minutes')
        then null
      else c.sale_prev_stage_id
    end,
    sale_order_created = case
      when new.direction = 'in'
        and c.sale_status = 'sold'
        and c.sale_marked_at is not null
        and c.sale_marked_at < (now() - interval '5 minutes')
        then false
      else c.sale_order_created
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
