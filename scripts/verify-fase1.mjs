import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

// Verifica Auth y políticas RLS usando únicamente la publishable key.
process.loadEnvFile(".env.local");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const pubKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const password = process.env.SEED_TEST_PASSWORD;

if (!url || !pubKey || !password) {
  console.error("Faltan variables en .env.local.");
  process.exit(1);
}

async function signInAs(email) {
  const client = createClient(url, pubKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await client.auth.signInWithPassword({ email, password });
  assert.equal(error, null, `Login falló para ${email}: ${error?.message}`);
  return client;
}

// 1. Anónimo no debe ver nada
const anon = createClient(url, pubKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const { data: anonLocs } = await anon.from("locations").select("id");
const { data: anonProfs } = await anon.from("profiles").select("id");
assert.equal(anonLocs?.length ?? 0, 0, "Anon vio locations");
assert.equal(anonProfs?.length ?? 0, 0, "Anon vio profiles");
console.log("OK · Usuario anónimo: 0 sedes, 0 perfiles");

// 2. Dueños (admin) ve 2 sedes y 3 perfiles
const admin = await signInAs("duenos@amangocol.com");
const { data: adminLocs } = await admin.from("locations").select("slug");
const { data: adminProfs } = await admin.from("profiles").select("email, role");
assert.equal(adminLocs?.length, 2, "Admin debe ver 2 sedes");
assert.equal(adminProfs?.length, 3, "Admin debe ver 3 perfiles");
console.log("OK · Dueños (admin): 2 sedes, 3 perfiles");

// 3. Sede Calle 76 ve solo calle-76 y solo su perfil, y no puede insertar sedes
const c76 = await signInAs("calle76@amangocol.com");
const { data: c76Locs } = await c76.from("locations").select("slug");
const { data: c76Profs } = await c76.from("profiles").select("email");
assert.deepEqual(c76Locs?.map((l) => l.slug), ["calle-76"]);
assert.deepEqual(c76Profs?.map((p) => p.email), ["calle76@amangocol.com"]);
const { error: c76InsertErr } = await c76
  .from("locations")
  .insert({ slug: "test-blocked", name: "Test" });
assert.ok(c76InsertErr, "Staff NO debe poder crear sedes");
console.log("OK · Sede Calle 76: solo calle-76, solo su perfil, escritura bloqueada");

// 4. Sede Calle 82 ve solo calle-82 y solo su perfil
const c82 = await signInAs("calle82@amangocol.com");
const { data: c82Locs } = await c82.from("locations").select("slug");
const { data: c82Profs } = await c82.from("profiles").select("email");
assert.deepEqual(c82Locs?.map((l) => l.slug), ["calle-82"]);
assert.deepEqual(c82Profs?.map((p) => p.email), ["calle82@amangocol.com"]);
console.log("OK · Sede Calle 82: solo calle-82, solo su perfil");

console.log("Todas las verificaciones de Fase 1 pasaron.");
