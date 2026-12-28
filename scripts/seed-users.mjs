import { createClient } from "@supabase/supabase-js";

// Crea o actualiza de forma idempotente las 3 cuentas iniciales en Supabase Auth.
// Requiere NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY y SEED_TEST_PASSWORD en .env.local.
process.loadEnvFile(".env.local");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
const password = process.env.SEED_TEST_PASSWORD;

if (!url || !secretKey || !password) {
  console.error(
    "Faltan variables en .env.local (NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, SEED_TEST_PASSWORD).",
  );
  process.exit(1);
}

const admin = createClient(url, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const ACCOUNTS = [
  {
    email: "duenos@amangocol.com",
    full_name: "Dueños Amango",
    role: "admin",
    location_slug: null,
  },
  {
    email: "calle76@amangocol.com",
    full_name: "Sede Calle 76",
    role: "location_staff",
    location_slug: "calle-76",
  },
  {
    email: "calle82@amangocol.com",
    full_name: "Sede Calle 82",
    role: "location_staff",
    location_slug: "calle-82",
  },
];

const { data: locations, error: locErr } = await admin
  .from("locations")
  .select("id, slug");

if (locErr) {
  console.error("No se pudieron leer las sedes:", locErr.message);
  process.exit(1);
}

const locationBySlug = new Map(locations.map((l) => [l.slug, l.id]));

const { data: listData, error: listErr } = await admin.auth.admin.listUsers({
  perPage: 100,
});
if (listErr) {
  console.error("No se pudieron listar usuarios:", listErr.message);
  process.exit(1);
}

const existingByEmail = new Map(
  listData.users.map((u) => [u.email?.toLowerCase(), u]),
);

for (const acc of ACCOUNTS) {
  const appMetadata = {
    role: acc.role,
    ...(acc.location_slug ? { location_slug: acc.location_slug } : {}),
  };
  const userMetadata = { full_name: acc.full_name };
  const existing = existingByEmail.get(acc.email);

  let userId;
  if (existing) {
    const { data, error } = await admin.auth.admin.updateUserById(existing.id, {
      password,
      email_confirm: true,
      app_metadata: appMetadata,
      user_metadata: userMetadata,
    });
    if (error) {
      console.error(`Error actualizando ${acc.email}:`, error.message);
      process.exit(1);
    }
    userId = data.user.id;
    console.log(`Actualizada: ${acc.email} (${acc.role})`);
  } else {
    const { data, error } = await admin.auth.admin.createUser({
      email: acc.email,
      password,
      email_confirm: true,
      app_metadata: appMetadata,
      user_metadata: userMetadata,
    });
    if (error) {
      console.error(`Error creando ${acc.email}:`, error.message);
      process.exit(1);
    }
    userId = data.user.id;
    console.log(`Creada: ${acc.email} (${acc.role})`);
  }

  // Asegura consistencia del perfil en public.profiles (útil si ya existía el usuario).
  const locationId = acc.location_slug
    ? (locationBySlug.get(acc.location_slug) ?? null)
    : null;

  const { error: profErr } = await admin.from("profiles").upsert({
    id: userId,
    full_name: acc.full_name,
    email: acc.email,
    role: acc.role,
    location_id: locationId,
    is_active: true,
  });

  if (profErr) {
    console.error(`Error sincronizando perfil de ${acc.email}:`, profErr.message);
    process.exit(1);
  }
}

console.log("Listo: las 3 cuentas están activas y sincronizadas con public.profiles.");
