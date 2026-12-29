-- Fase 5: respuestas rápidas (botones y atajos por palabra corta en la Bandeja)

create table public.quick_replies (
  id uuid primary key default gen_random_uuid(),
  shortcut text not null unique,
  title text not null,
  body text not null,
  position integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index quick_replies_position_idx on public.quick_replies (position, title);

create trigger quick_replies_set_updated_at
  before update on public.quick_replies
  for each row execute function public.set_updated_at();

alter table public.quick_replies enable row level security;

create policy "quick_replies_select" on public.quick_replies
  for select to authenticated
  using (public.current_user_role() is not null);

create policy "quick_replies_admin_write" on public.quick_replies
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Respuestas rápidas iniciales de Amango
insert into public.quick_replies (shortcut, title, body, position) values
  (
    'promos',
    'Promociones',
    E'¡Hola! 🥭 Bienvenido a Amango, gracias por escribirnos.\n\nDel 23 al 30 de diciembre tenemos estas promos:\n\n💛 Doble Maracumango: 2 Maracumangos por $29.000\n🔥 Combo Frappes: 1 Maracumango + 1 Chamoyada por $28.000\n🥭 Combo Mangoladas: 2 Mangoladas de 12 oz por $20.000\n🎉 Amango Amigos: 2 Maracumangos + 2 Chamoyadas + 4 paletas por $66.000\n\n¿Cuál se te antoja hoy? 😋',
    1
  ),
  (
    'datos',
    'Pedir datos',
    E'Para coordinar el envío, ¿me puedes compartir los siguientes datos? 📦✨\n\n📍 Nombre y apellido:\n🏠 Dirección exacta:\n🏙️ Barrio y ciudad:\n📞 Número de contacto:\n\nTe confirmo el costo del envío y los métodos de pago una vez tenga la información. 😊',
    2
  ),
  (
    'domicilio',
    'Domicilio y total',
    E'El costo del domicilio es de $ 0.000 🛵, El total a pagar sería $ 0.000.\n\nPor favor, confirmar su pedido y método de pago ☺️',
    3
  ),
  (
    'chamoy',
    'Precios Chamoy',
    E'Nuestros precios de las presentaciones  de Chamoy son: \nMini 140ml $12.000 \nMediano 240ml $22,000 \nGrande 540ml $40.000 \nFamiliar 1,100ml $70.000 \n5 Litros $253,000 \nSi eres emprendedor o quieres ser revendedor de nuestro Chamoy déjanoslo saber y te ofrecemos los paquetes que tenemos para ti.',
    4
  ),
  (
    'revendedor',
    'Revendedores',
    E'¡Genial! 😊 Te comparto nuestros descuentos para revendedores:\n\n📌 Mínimo de compra: 12 unidades combinadas\n\n✅ 12+ unidades – 25% de descuento\n✅ 24+ unidades – 30% de descuento\n✅ 36+ unidades – 32% de descuento\n\n📦 Presentaciones disponibles:\n\nMini (140 ml) – $12.000\nMediano (260 ml) – $22.000\nGrande (540 ml) – $40.000\nFamiliar (1.100 ml) – $70.000\nCuéntame, ¿cuántas unidades te interesan y de qué tamaños? 😊',
    5
  ),
  (
    'sede82',
    'Sede 82',
    E'Amig@ te estas comunicando con la sede de la 82 y nuestra direccion es calle 82  #44-47',
    6
  ),
  (
    'sede76',
    'Sede 76',
    E'Amig@ te estas comunicando con la sede de la 76 y nuestra direccion es calle 76 #66-41',
    7
  ),
  (
    'envio',
    'Envío nacional',
    E'Amig@, el costo del envio para alla es de $ .000 pesos por medio de interrapidisimo, llegaria de 2  a  3 dias aproximadamente, el valor del envio se debe cancelar al recibir el pedido y el valor total del pedido se debe cancelar por anticipado.\n\nMe indica cual presentacion quisiera que le enviemos. ❤️',
    8
  ),
  (
    'horario',
    'Horario',
    E'🕒 Horario de Atención - Amango 🕒\n\n📅 Lunes a Viernes: 12:00 p.m. - 8:00 p.m.\n📅 Sábados, Domingos y Festivos: 1:00 p.m. - 9:00 p.m.\n\n¡Te esperamos!',
    9
  ),
  (
    'mangolada',
    'Qué es Mangolada',
    E'¿Qué es la Mangolada?\n\nEs nuestra especialidad y antes se conocía como Mango Chelada. 🥭💛\n\nDeliciosas tiras de mango sumergidas en una bebida refrescante tipo limonada, con el toque perfecto de sal, pimienta y limón. ¡Fresca, única y llena de sabor! 🤤',
    10
  )
on conflict (shortcut) do nothing;
