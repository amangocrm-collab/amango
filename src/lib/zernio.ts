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
 * Valida la firma HMAC-SHA256 enviada en `X-Zernio-Signature`.
 * Acepta tanto hex plano como prefijo `sha256=`.
 */
export function verifyZernioSignature(
  rawBody: string,
  signatureHeader: string | null,
): boolean {
  const secret = process.env.ZERNIO_WEBHOOK_SECRET;
  if (!secret) return true; // Si aún no se configura secreto, deja pasar (se advierte en UI).
  if (!signatureHeader) return false;

  const provided = signatureHeader.replace(/^sha256=/i, "").trim();
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");

  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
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
        phone: typeof acc.phoneNumber === "string" ? acc.phoneNumber : null,
        status: String(acc.status ?? "connected"),
      });
    }
  } catch {
    // Continuar para revisar phone-numbers también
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
    // Ignorar si la cuenta aún no tiene números provisionados
  }

  return results;
}
