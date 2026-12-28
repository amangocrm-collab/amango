import { createClient } from "@supabase/supabase-js";

// Pobla datos de ejemplo realistas en Calle 76 y Calle 82 para probar todas las
// pantallas (Bandeja, Contactos, Pedidos, Dashboard). Es idempotente.
process.loadEnvFile(".env.local");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;

if (!url || !secretKey) {
  console.error("Faltan variables de Supabase en .env.local.");
  process.exit(1);
}

const admin = createClient(url, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { count: existingContacts } = await admin
  .from("contacts")
  .select("id", { count: "exact", head: true });

if ((existingContacts ?? 0) > 0) {
  console.log(`Ya existen ${existingContacts} contactos; omito seed demo.`);
  process.exit(0);
}

const [
  { data: locations },
  { data: channels },
  { data: stages },
  { data: zones },
  { data: products },
  { data: profiles },
] = await Promise.all([
  admin.from("locations").select("id, slug, name"),
  admin.from("channels").select("id, location_id"),
  admin.from("pipeline_stages").select("id, slug"),
  admin.from("delivery_zones").select("id, location_id, name, fee"),
  admin.from("products").select("id, name, price"),
  admin.from("profiles").select("id, email, location_id, role"),
]);

const locId = (slug) => locations.find((l) => l.slug === slug)?.id;
const chanId = (locationId) =>
  channels.find((c) => c.location_id === locationId)?.id;
const stageId = (slug) => stages.find((s) => s.slug === slug)?.id;
const prod = (substr) => products.find((p) => p.name.includes(substr));
const zone = (locationId, substr) =>
  zones.find((z) => z.location_id === locationId && z.name.includes(substr));
const staffOf = (locationId) =>
  profiles.find((p) => p.location_id === locationId)?.id ?? null;

const c76 = locId("calle-76");
const c82 = locId("calle-82");
const now = Date.now();
const minsAgo = (m) => new Date(now - m * 60_000).toISOString();

const DEMO_SCENARIOS = [
  // ---- SEDE CALLE 76 ----
  {
    locationId: c76,
    contact: {
      full_name: "Camila Mendoza",
      phone: "+573004128890",
      tags: ["frecuente", "nequi"],
      address: "Cra 58 #75-42, Apto 302",
      zoneSubstr: "La Concepción",
    },
    note: "Siempre pide extra limón y tajín aparte.",
    convStatus: "open",
    messages: [
      { dir: "in", body: "Hola! Tienen Mangolada grande y una Chamoyada?", at: minsAgo(24) },
      { dir: "out", body: "¡Hola Camila! Claro que sí 🥭 Ambas están disponibles hoy. ¿A la dirección de siempre en Cra 58?", at: minsAgo(21) },
      { dir: "in", body: "Sí por fa! Con extra limón. Ya te paso el Nequi", at: minsAgo(6) },
    ],
    order: {
      stage: "esperando-pago",
      fulfillment: "delivery",
      payment_method: "nequi",
      payment_status: "pending",
      notes: "Extra limón y tajín aparte",
      items: [
        { substr: "Mangolada Grande", qty: 1 },
        { substr: "Chamoyada", qty: 1 },
      ],
    },
  },
  {
    locationId: c76,
    contact: {
      full_name: "Andrés Paternina",
      phone: "+573157723411",
      tags: ["nuevo"],
      address: "Calle 74 #52-18",
      zoneSubstr: "El Prado",
    },
    convStatus: "open",
    messages: [
      { dir: "in", body: "Buenas tardes, cuánto cuesta el domicilio al Prado y qué combos tienen hoy?", at: minsAgo(4) },
    ],
    order: null,
  },
  {
    locationId: c76,
    contact: {
      full_name: "Laura De La Rosa",
      phone: "+573108849201",
      tags: ["frecuente"],
      address: "Cra 53 #76-120",
      zoneSubstr: "El Prado",
    },
    convStatus: "closed",
    messages: [
      { dir: "in", body: "Hola quiero el Combo Amango Amigos para oficina!", at: minsAgo(210) },
      { dir: "out", body: "¡Perfecto Laura! Queda en $66.000 + $5.000 de domicilio. ¿Cómo pagas?", at: minsAgo(207) },
      { dir: "in", body: "Transferencia Bancolombia, ya envié comprobante", at: minsAgo(200) },
      { dir: "out", body: "Confirmado 💚 Ya salió tu pedido con el domiciliario.", at: minsAgo(170) },
    ],
    order: {
      stage: "entregado",
      fulfillment: "delivery",
      payment_method: "bancolombia",
      payment_status: "paid",
      notes: "Dejar en portería",
      items: [{ substr: "Combo Amango Amigos", qty: 1 }],
    },
  },
  {
    locationId: c76,
    contact: {
      full_name: "Mateo Herrera",
      phone: "+573016549821",
      tags: ["recoger"],
      address: null,
      zoneSubstr: null,
    },
    convStatus: "pending",
    messages: [
      { dir: "in", body: "Hola, paso en 15 min por 2 MangoManzana y 1 Waffle de pollo", at: minsAgo(35) },
      { dir: "out", body: "¡De una Mateo! Ya los pusimos a preparar. Total $73.500.", at: minsAgo(33) },
    ],
    order: {
      stage: "preparacion",
      fulfillment: "pickup",
      payment_method: "cash",
      payment_status: "pending",
      notes: "Recoge en sede Calle 76",
      items: [
        { substr: "MangoManzana", qty: 2 },
        { substr: "Waffle de Pollo", qty: 1 },
      ],
    },
  },

  // ---- SEDE CALLE 82 ----
  {
    locationId: c82,
    contact: {
      full_name: "Valeria Char",
      phone: "+573129934500",
      tags: ["frecuente", "vip"],
      address: "Cra 51B #84-90, Torre 2",
      zoneSubstr: "Riomar",
    },
    note: "Prefiere pago por link o Daviplata.",
    convStatus: "open",
    messages: [
      { dir: "in", body: "Holaa! Pido un Combo Frappes y 2 Chamoletas para Riomar 🥭", at: minsAgo(48) },
      { dir: "out", body: "¡Hola Valeria! Listo, son $43.000 + $6.000 de domicilio ($49.000). ¿Daviplata?", at: minsAgo(45) },
      { dir: "in", body: "Sí, pagado! Me avisas cuando salga", at: minsAgo(38) },
      { dir: "out", body: "Ya va en camino con nuestro domiciliario 🛵", at: minsAgo(15) },
    ],
    order: {
      stage: "en-camino",
      fulfillment: "delivery",
      payment_method: "daviplata",
      payment_status: "paid",
      notes: "Llamar al llegar a portería",
      items: [
        { substr: "Combo Frappes", qty: 1 },
        { substr: "Chamoleta", qty: 2 },
      ],
    },
  },
  {
    locationId: c82,
    contact: {
      full_name: "Sebastián Visbal",
      phone: "+573184429012",
      tags: ["nuevo"],
      address: "Calle 94 #51B-43",
      zoneSubstr: "Buenavista",
    },
    convStatus: "open",
    messages: [
      { dir: "in", body: "Hola, me mandan link de pago para 2 Mangoladas pequeñas y 1 Sándwich de pollo por favor", at: minsAgo(9) },
    ],
    order: {
      stage: "nuevo",
      fulfillment: "delivery",
      payment_method: "payment_link",
      payment_status: "pending",
      notes: "Enviar link de pago",
      items: [
        { substr: "Mangolada Pequeña", qty: 2 },
        { substr: "Sándwich de Pollo", qty: 1 },
      ],
    },
  },
  {
    locationId: c82,
    contact: {
      full_name: "Daniela Orozco",
      phone: "+573045561299",
      tags: ["frecuente"],
      address: "Calle 82 #46-21",
      zoneSubstr: "Riomar",
    },
    convStatus: "closed",
    messages: [
      { dir: "in", body: "Quiero un frasco de chamoy y Doble Maracumango", at: minsAgo(300) },
      { dir: "out", body: "¡Con gusto Daniela! Queda en $47.000 + $6.000 domicilio.", at: minsAgo(296) },
      { dir: "in", body: "Listo pagado por Nequi", at: minsAgo(290) },
      { dir: "out", body: "¡Entregado! Gracias por pedir en Amango 💛", at: minsAgo(250) },
    ],
    order: {
      stage: "entregado",
      fulfillment: "delivery",
      payment_method: "nequi",
      payment_status: "paid",
      notes: "",
      items: [
        { substr: "Frasco Salsa Chamoy", qty: 1 },
        { substr: "Doble Maracumango", qty: 1 },
      ],
    },
  },
  {
    locationId: c82,
    contact: {
      full_name: "Jorge Cantillo",
      phone: "+573203318874",
      tags: [],
      address: "Cra 43 #80-15",
      zoneSubstr: "Boston",
    },
    convStatus: "closed",
    messages: [
      { dir: "in", body: "Al final no alcanzo a pedir hoy, cancelo gracias", at: minsAgo(400) },
      { dir: "out", body: "Sin problema Jorge, cuando quieras aquí estamos 🥭", at: minsAgo(395) },
    ],
    order: {
      stage: "cancelado",
      fulfillment: "delivery",
      payment_method: "cash",
      payment_status: "pending",
      notes: "Cliente canceló por horario",
      items: [{ substr: "Mango en Tiras", qty: 1 }],
    },
  },
];

for (const s of DEMO_SCENARIOS) {
  const z = s.contact.zoneSubstr ? zone(s.locationId, s.contact.zoneSubstr) : null;
  const staffId = staffOf(s.locationId);

  const { data: contact, error: cErr } = await admin
    .from("contacts")
    .insert({
      location_id: s.locationId,
      full_name: s.contact.full_name,
      phone: s.contact.phone,
      tags: s.contact.tags,
      default_address: s.contact.address,
      default_zone_id: z?.id ?? null,
    })
    .select("id")
    .single();
  if (cErr) throw cErr;

  if (s.note) {
    const { error: nErr } = await admin.from("contact_notes").insert({
      contact_id: contact.id,
      location_id: s.locationId,
      author_id: staffId,
      body: s.note,
    });
    if (nErr) throw nErr;
  }

  const { data: conv, error: convErr } = await admin
    .from("conversations")
    .insert({
      location_id: s.locationId,
      contact_id: contact.id,
      channel_id: chanId(s.locationId),
      status: s.convStatus,
      assigned_to: staffId,
      last_message_at: s.messages[0].at,
    })
    .select("id")
    .single();
  if (convErr) throw convErr;

  for (const m of s.messages) {
    const { error: mErr } = await admin.from("messages").insert({
      conversation_id: conv.id,
      location_id: s.locationId,
      direction: m.dir,
      sender_type: m.dir === "in" ? "contact" : "staff",
      sender_profile_id: m.dir === "out" ? staffId : null,
      body: m.body,
      status: "delivered",
      created_at: m.at,
    });
    if (mErr) throw mErr;
  }

  if (s.order) {
    const { data: ord, error: oErr } = await admin
      .from("orders")
      .insert({
        contact_id: contact.id,
        conversation_id: conv.id,
        location_id: s.locationId,
        stage_id: stageId(s.order.stage),
        assigned_to: staffId,
        fulfillment: s.order.fulfillment,
        address: s.order.fulfillment === "delivery" ? s.contact.address : null,
        delivery_zone_id: s.order.fulfillment === "delivery" ? (z?.id ?? null) : null,
        delivery_fee: s.order.fulfillment === "delivery" ? (z?.fee ?? 0) : 0,
        payment_method: s.order.payment_method,
        payment_status: s.order.payment_status,
        notes: s.order.notes || null,
      })
      .select("id")
      .single();
    if (oErr) throw oErr;

    const itemsPayload = s.order.items.map((it) => {
      const p = prod(it.substr);
      return {
        order_id: ord.id,
        location_id: s.locationId,
        product_id: p?.id ?? null,
        product_name: p?.name ?? it.substr,
        quantity: it.qty,
        unit_price: p?.price ?? 15000,
      };
    });

    const { error: iErr } = await admin.from("order_items").insert(itemsPayload);
    if (iErr) throw iErr;
  }
}

console.log(`Seed demo listo: ${DEMO_SCENARIOS.length} clientes, conversaciones y pedidos creados.`);
