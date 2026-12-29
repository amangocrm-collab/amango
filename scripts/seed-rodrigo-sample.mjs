import { createClient } from "@supabase/supabase-js";
import { parseAmangoWhatsAppOrder } from "../src/lib/order-parser.ts";

// Inserta de forma idempotente el mensaje de ejemplo real de amangocol.com (rodrigo, Sede 82)
// para probar el botón Venta / No venta, el +1 junto al nombre y el deshacer de 5 minutos.
process.loadEnvFile(".env.local");

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const SAMPLE_MSG = `¡Hola Amango! 🥭 Quiero hacer un pedido a Sede 82:

🛒 *MI PEDIDO:*

1. *Limonada de mango*
   Cantidad: 1
   • Sin tajín
   Subtotal: $ 14.000

─────────────────────
💰 *RESUMEN:*
Subtotal: $ 14.000
Domicilio (Villa Santos): $ 9.000
*TOTAL: $ 23.000*

📍 *ENTREGA:*
Modalidad: Domicilio 🛵
Nombre: rodrigo
Celular: 3162423358
Barrio: Villa Santos
Dirección/Ref: calle 109#49e-87

💳 *PAGO:* Transferencia

🏪 Sede que atenderá: Sede 82 (Calle 82 #44-47, Barranquilla)

¡Gracias! 💛`;

const { data: loc } = await admin
  .from("locations")
  .select("id")
  .eq("slug", "calle-82")
  .single();

const { data: existing } = await admin
  .from("contacts")
  .select("id")
  .eq("location_id", loc.id)
  .eq("phone", "+573162423358")
  .maybeSingle();

if (existing) {
  console.log("El chat de prueba de rodrigo ya existe.");
  process.exit(0);
}

const [{ data: channel }, { data: zone }] = await Promise.all([
  admin.from("channels").select("id").eq("location_id", loc.id).limit(1).single(),
  admin
    .from("delivery_zones")
    .select("id")
    .eq("location_id", loc.id)
    .ilike("name", "%Villa Santos%")
    .limit(1)
    .maybeSingle(),
]);

const parsed = parseAmangoWhatsAppOrder(SAMPLE_MSG);

const { data: contact, error: cErr } = await admin
  .from("contacts")
  .insert({
    location_id: loc.id,
    full_name: "rodrigo",
    phone: "+573162423358",
    tags: ["web"],
    default_address: "calle 109#49e-87",
    default_zone_id: zone?.id ?? null,
  })
  .select("id")
  .single();
if (cErr) throw cErr;

const { data: conv, error: convErr } = await admin
  .from("conversations")
  .insert({
    location_id: loc.id,
    contact_id: contact.id,
    channel_id: channel.id,
    status: "open",
    sale_status: "pending",
    parsed_order: parsed,
  })
  .select("id")
  .single();
if (convErr) throw convErr;

const { error: mErr } = await admin.from("messages").insert({
  conversation_id: conv.id,
  location_id: loc.id,
  direction: "in",
  sender_type: "contact",
  body: SAMPLE_MSG,
  status: "received",
});
if (mErr) throw mErr;

console.log("Chat de prueba de rodrigo (pedido web Sede 82 · $23.000) creado.");
