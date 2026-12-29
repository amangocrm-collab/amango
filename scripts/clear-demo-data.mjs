import { createClient } from "@supabase/supabase-js";

// Limpia todos los chats, contactos, pedidos y eventos de prueba para dejar el CRM en blanco.
// Conserva sedes (locations), cuentas (profiles), canales WhatsApp, etapas, menú y zonas.
process.loadEnvFile(".env.local");

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const TABLES_IN_ORDER = [
  "order_stage_history",
  "order_items",
  "web_order_attributions",
  "messages",
  "contact_notes",
  "conversations",
  "orders",
  "contacts",
  "webhook_events",
];

for (const table of TABLES_IN_ORDER) {
  const { error } = await admin
    .from(table)
    .delete()
    .neq("id", "00000000-0000-0000-0000-000000000000");
  if (error) {
    console.error(`Error limpiando ${table}:`, error.message);
    process.exit(1);
  }
  console.log(`Limpia: ${table}`);
}

console.log("Base de datos operativa lista en blanco (sedes, cuentas, menú y zonas intactos).");
