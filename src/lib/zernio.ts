import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { Zernio } from "@zernio/node";

// Cliente de Zernio API v2 solo para el servidor.
export function createZernioClient() {
  const apiKey = process.env.ZERNIO_API_KEY;
  if (!apiKey) {
    throw new Error("Falta ZERNIO_API_KEY en las variables de entorno.");
  }
  return new Zernio({ apiKey });
}

export function isZernioConfigured(): boolean {
  return Boolean(process.env.ZERNIO_API_KEY);
}

/**
 * Valida firmas de webhooks de Zernio:
 * - v2 (Standard Webhooks): headers `webhook-id`, `webhook-timestamp`, `webhook-signature`
 *   con secreto `whsec_<base64>` (o texto plano) y formato `v1,<base64>`.
 * - v1: header `X-Zernio-Signature` con HMAC-SHA256 hex del cuerpo crudo.
 */
export function verifyZernioWebhook(
  rawBody: string,
  headers: Headers,
): boolean {
  const secret = process.env.ZERNIO_WEBHOOK_SECRET;
  if (!secret) return true;

  // 1) Formato v2 Standard Webhooks
  const whId = headers.get("webhook-id");
  const whTs = headers.get("webhook-timestamp");
  const whSig = headers.get("webhook-signature");

  if (whId && whTs && whSig) {
    const keyBytes = secret.startsWith("whsec_")
      ? Buffer.from(secret.slice("whsec_".length), "base64")
      : Buffer.from(secret, "utf8");

    const signedContent = `${whId}.${whTs}.${rawBody}`;
    const expectedB64 = createHmac("sha256", keyBytes)
      .update(signedContent)
      .digest("base64");

    const candidates = whSig.trim().split(/\s+/);
    for (const token of candidates) {
      const [version, sig] = token.split(",", 2);
      if (version !== "v1" || !sig) continue;
      const a = Buffer.from(sig, "utf8");
      const b = Buffer.from(expectedB64, "utf8");
      if (a.length === b.length && timingSafeEqual(a, b)) {
        return true;
      }
    }
    return false;
  }

  // 2) Formato v1 legacy (X-Zernio-Signature hex)
  const v1Sig = headers.get("x-zernio-signature");
  if (!v1Sig) return false;
  const provided = v1Sig.replace(/^sha256=/i, "").trim();
  const expectedHex = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expectedHex, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Obtiene el perfil principal de Zernio o crea "Amango" si no hay ninguno. */
export async function getOrCreateZernioProfileId(): Promise<string> {
  const zernio = createZernioClient();
  const list = (await zernio.v2.profiles.listProfiles()) as {
    data?: Array<Record<string, unknown>>;
    profiles?: Array<Record<string, unknown>>;
  };
  const profiles = list.data ?? list.profiles ?? [];
  const first = profiles[0];
  if (first) {
    const existingId = String(first.id ?? first._id ?? "");
    if (existingId) return existingId;
  }

  const created = (await zernio.v2.profiles.createProfile({
    body: { name: "Amango" },
  })) as Record<string, unknown>;
  const id = String(created.id ?? created._id ?? "");
  if (!id) throw new Error("Zernio no devolvió un profileId válido.");
  return id;
}

export type WhatsAppOnboardingMode = "business_app" | "api";

/** Inicia el flujo oficial Embedded Signup de WhatsApp mediante Zernio API v2. */
export async function startWhatsAppConnection(params: {
  redirectUrl: string;
  onboarding: WhatsAppOnboardingMode;
}): Promise<{ connectionId: string; authUrl: string; profileId: string }> {
  const zernio = createZernioClient();
  const profileId = await getOrCreateZernioProfileId();

  const started = (await zernio.v2.connections.createConnection({
    body: {
      platform: "whatsapp",
      profileId,
      redirectUrl: params.redirectUrl,
      onboarding: params.onboarding,
    } as never,
  })) as Record<string, unknown>;

  const authUrl = typeof started.authUrl === "string" ? started.authUrl : "";
  const connectionId = String(started.id ?? "");
  if (!authUrl || !connectionId) {
    throw new Error(
      "Zernio no devolvió una URL de autorización de WhatsApp. Revisa tu plan o credenciales.",
    );
  }
  return { connectionId, authUrl, profileId };
}

export type ZernioConnectionOption = {
  id: string;
  label: string;
  phone: string | null;
};

export async function getZernioConnectionState(connectionId: string): Promise<{
  status: string;
  accountIds: string[];
  options: ZernioConnectionOption[];
}> {
  const zernio = createZernioClient();
  const conn = (await zernio.v2.connections.getConnection({
    path: { connectionId },
  })) as Record<string, unknown>;

  const rawOptions = Array.isArray(conn.options)
    ? (conn.options as Array<Record<string, unknown>>)
    : [];

  return {
    status: String(conn.status ?? ""),
    accountIds: Array.isArray(conn.accountIds)
      ? conn.accountIds.map(String)
      : [],
    options: rawOptions.map((o) => ({
      id: String(o.id ?? ""),
      label: String(o.name ?? o.displayName ?? o.username ?? o.id ?? ""),
      phone:
        typeof o.phoneNumber === "string"
          ? o.phoneNumber
          : typeof o.username === "string"
            ? o.username
            : null,
    })),
  };
}

export async function completeZernioWhatsAppSelection(params: {
  connectionId: string;
  optionId: string;
  completionToken?: string;
}): Promise<{ accountId: string; phone: string | null }> {
  const zernio = createZernioClient();
  const done = (await zernio.v2.connections.completeConnection({
    path: { connectionId: params.connectionId },
    body: {
      optionIds: [params.optionId],
      ...(params.completionToken
        ? { completionToken: params.completionToken }
        : {}),
    } as never,
  })) as Record<string, unknown>;

  const accountIds = Array.isArray(done.accountIds)
    ? done.accountIds.map(String)
    : [];
  const accountId = accountIds[0];
  if (!accountId) {
    throw new Error("No se obtuvo accountId al completar la selección.");
  }

  let phone: string | null = null;
  try {
    const accounts = await fetchZernioWhatsAppChannels();
    phone = accounts.find((a) => a.id === accountId)?.phone ?? null;
  } catch {
    // Opcional
  }

  return { accountId, phone };
}

export type ZernioSendResult = {
  sent: boolean;
  zernioMessageId?: string;
  zernioConversationId?: string;
  mode: "zernio" | "local" | "error";
  error?: string;
};

/**
 * Envía un mensaje de WhatsApp mediante Zernio API v2 si el canal está conectado.
 * Si el canal aún está en modo prueba (sin zernio_account_id), guarda local sin fallar.
 */
export async function sendWhatsAppMessage(params: {
  zernioAccountId: string | null;
  zernioConversationId: string | null;
  recipientPhone: string;
  body: string;
}): Promise<ZernioSendResult> {
  if (!process.env.ZERNIO_API_KEY || !params.zernioAccountId) {
    return { sent: false, mode: "local" };
  }

  try {
    const zernio = createZernioClient();
    const payload = params.zernioConversationId
      ? {
          conversationId: params.zernioConversationId,
          message: params.body,
        }
      : {
          accountId: params.zernioAccountId,
          to: params.recipientPhone,
          message: params.body,
        };

    const res = await zernio.v2.conversations.sendMessage({
      body: payload as never,
    });

    const data = res as Record<string, unknown>;
    return {
      sent: true,
      mode: "zernio",
      zernioMessageId:
        typeof data.messageId === "string"
          ? data.messageId
          : typeof data.id === "string"
            ? data.id
            : undefined,
      zernioConversationId:
        typeof data.conversationId === "string"
          ? data.conversationId
          : (params.zernioConversationId ?? undefined),
    };
  } catch (err) {
    return {
      sent: false,
      mode: "error",
      error: err instanceof Error ? err.message : "Error enviando por Zernio",
    };
  }
}

export type ZernioRemoteChannel = {
  id: string;
  platform: string;
  label: string;
  phone: string | null;
  status: string;
};

/** Lista cuentas y números WhatsApp conectados en la cuenta de Zernio. */
export async function fetchZernioWhatsAppChannels(): Promise<
  ZernioRemoteChannel[]
> {
  if (!process.env.ZERNIO_API_KEY) return [];

  const zernio = createZernioClient();
  const results: ZernioRemoteChannel[] = [];

  try {
    const accountsRes = (await zernio.v2.accounts.listAccounts()) as {
      data?: Array<Record<string, unknown>>;
    };
    for (const acc of accountsRes.data ?? []) {
      const id = String(acc.id ?? acc._id ?? "");
      if (!id) continue;
      const platform = String(acc.platform ?? "");
      if (platform !== "whatsapp") continue;
      results.push({
        id,
        platform,
        label: String(acc.displayName ?? acc.username ?? acc.name ?? id),
        phone:
          typeof acc.phoneNumber === "string"
            ? acc.phoneNumber
            : typeof acc.username === "string"
              ? acc.username
              : null,
        status: String(acc.status ?? "connected"),
      });
    }
  } catch {
    // Continuar con phone-numbers
  }

  try {
    const phonesRes = (await zernio.v2.phoneNumbers.listPhoneNumbers()) as {
      data?: Array<Record<string, unknown>>;
      sandbox?: { accountId?: string; phoneNumber?: string };
    };
    for (const num of phonesRes.data ?? []) {
      const id = String(num.accountId ?? num.id ?? "");
      if (!id || results.some((r) => r.id === id)) continue;
      results.push({
        id,
        platform: "whatsapp",
        label: String(num.displayName ?? num.phoneNumber ?? id),
        phone: typeof num.phoneNumber === "string" ? num.phoneNumber : null,
        status: String(num.status ?? "active"),
      });
    }
    if (
      phonesRes.sandbox?.accountId &&
      !results.some((r) => r.id === phonesRes.sandbox?.accountId)
    ) {
      results.push({
        id: phonesRes.sandbox.accountId,
        platform: "whatsapp",
        label: "WhatsApp Sandbox (Zernio)",
        phone: phonesRes.sandbox.phoneNumber ?? null,
        status: "sandbox",
      });
    }
  } catch {
    // Ignorar si no hay números provisionados
  }

  return results;
}
