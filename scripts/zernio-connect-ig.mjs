import { mkdirSync, writeFileSync } from "node:fs";
import { Zernio } from "@zernio/node";

// Carga ZERNIO_API_KEY desde .env (ignorado por git)
process.loadEnvFile(".env");

if (!process.env.ZERNIO_API_KEY) {
  console.error("Falta ZERNIO_API_KEY en .env");
  process.exit(1);
}

const zernio = new Zernio();

// 1. Reutilizar perfil existente o crear uno para Amango
const profilesRes = await zernio.v2.profiles.listProfiles();
const profiles = profilesRes.data ?? profilesRes.profiles ?? [];
let profile = profiles[0];

if (!profile) {
  profile = await zernio.v2.profiles.createProfile({
    body: { name: "Amango" },
  });
}

const profileId = profile.id ?? profile._id;

// 2. Revisar si ya hay cuentas conectadas (Instagram o WhatsApp)
const accountsRes = await zernio.v2.accounts.listAccounts();
const accounts = accountsRes.data ?? accountsRes.accounts ?? [];
const igAccount = accounts.find((a) => a.platform === "instagram");

// 3. Si no hay Instagram conectado, iniciar conexión OAuth v2
let connection = null;
if (!igAccount) {
  connection = await zernio.v2.connections.createConnection({
    body: {
      platform: "instagram",
      profileId,
      redirectUrl: "https://amangocol.com/",
    },
  });
}

mkdirSync(".tmp", { recursive: true });
const state = {
  profileId,
  profileName: profile.name,
  accounts: accounts.map((a) => ({
    id: a.id ?? a._id,
    platform: a.platform,
    username: a.username ?? a.displayName ?? a.name ?? null,
    status: a.status ?? null,
  })),
  connectionId: connection?.id ?? null,
  authUrl: connection?.authUrl ?? null,
  connectionStatus: connection?.status ?? (igAccount ? "already_connected" : null),
};

writeFileSync(".tmp/zernio_connection.json", JSON.stringify(state, null, 2));
console.log(JSON.stringify(state, null, 2));
