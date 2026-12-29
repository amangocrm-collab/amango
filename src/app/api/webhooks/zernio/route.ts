import { NextResponse, type NextRequest } from "next/server";
import { normalizePhone } from "@/lib/format";
import { flushPendingMetaPurchases } from "@/lib/meta-capi";
import { parseAmangoWhatsAppOrder } from "@/lib/order-parser";
import { notifyLocationPush } from "@/lib/push";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyZernioWebhook } from "@/lib/zernio";

export const runtime = "nodejs";

type UnknownRecord = Record<string, unknown>;

function str(val: unknown): string {
  return typeof val === "string" ? val : "";
}

/**
 * Webhook de entrada de Zernio (compatible con API v2 Standard Webhooks y v1).
 * 1. Valida firma HMAC (`webhook-signature` en v2 o `X-Zernio-Signature` en v1).
 * 2. Deduplica atómicamente en `webhook_events` usando `webhook-id` / `id`.
 * 3. Crea o actualiza contacto, conversación y mensaje, y envía alerta push a la sede.
 */
export async function POST(request: NextRequest) {
  const rawBody = await request.text();

  if (!verifyZernioWebhook(rawBody, request.headers)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: UnknownRecord;
  try {
    payload = JSON.parse(rawBody) as UnknownRecord;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const eventId =
    request.headers.get("webhook-id") ||
    request.headers.get("x-zernio-event-id") ||
    str(payload.id) ||
    crypto.randomUUID();
  const eventType =
    str(payload.type) ||
    request.headers.get("x-zernio-event") ||
    str(payload.event) ||
    "unknown";

  const admin = createAdminClient();

  // Deduplicación atómica usando constraint unique(zernio_event_id)
  const { error: logErr } = await admin.from("webhook_events").insert({
    zernio_event_id: eventId,
    event_type: eventType,
    payload: payload as never,
  });

  if (logErr) {
    if (logErr.code === "23505") {
      return NextResponse.json({ ok: true, duplicate: true });
    }
    return NextResponse.json({ error: logErr.message }, { status: 500 });
  }

  if (eventType === "webhook.test") {
    await admin
      .from("webhook_events")
      .update({ processed_at: new Date().toISOString() })
      .eq("zernio_event_id", eventId);
    return NextResponse.json({ ok: true, test: true });
  }

  if (eventType !== "message.received") {
    await admin
      .from("webhook_events")
      .update({ processed_at: new Date().toISOString() })
      .eq("zernio_event_id", eventId);
    return NextResponse.json({ ok: true, ignored: eventType });
  }

  try {
    // Soportar tanto formato v2 (data.object / data.conversation) como v1 (message / account)
    const dataObj = (payload.data ?? {}) as UnknownRecord;
    const v2Object = (dataObj.object ?? {}) as UnknownRecord;
    const v2Conv = (dataObj.conversation ?? {}) as UnknownRecord;
    const v1Msg = (payload.message ?? {}) as UnknownRecord;
    const v1Account = (payload.account ?? {}) as UnknownRecord;
    const v1Sender = (v1Msg.sender ?? payload.sender ?? {}) as UnknownRecord;
    const v1Conv = (payload.conversation ?? v1Msg.conversation ?? {}) as UnknownRecord;

    const isV2 = Boolean(payload.apiVersion === 2 || dataObj.object);
    const msgObj = isV2 ? v2Object : v1Msg;

    const platform = (
      str(msgObj.platform) ||
      str(v1Conv.platform) ||
      "whatsapp"
    ).toLowerCase();

    // Este CRM atiende solo WhatsApp
    if (platform !== "whatsapp") {
      await admin
        .from("webhook_events")
        .update({ processed_at: new Date().toISOString() })
        .eq("zernio_event_id", eventId);
      return NextResponse.json({ ok: true, ignoredPlatform: platform });
    }

    const accountId =
      str(v2Object.accountId) ||
      str(v1Account.accountId) ||
      str(payload.accountId) ||
      str(v1Msg.accountId) ||
      str(v1Conv.accountId);

    const zernioConvId =
      str(v2Conv.id) ||
      str(v2Object.conversationId) ||
      str(v1Conv.id) ||
      str(v1Msg.conversationId) ||
      str(payload.conversationId) ||
      null;

    const zernioMsgId =
      str(dataObj.zernioMessageId) ||
      str(msgObj.id) ||
      str(msgObj.messageId) ||
      eventId;

    const bodyText =
      str(msgObj.message) ||
      str(msgObj.text) ||
      str(msgObj.body) ||
      str(msgObj.content) ||
      "[Archivo adjunto]";

    const rawPhone =
      str(v2Object.senderPhoneNumber) ||
      str(v2Object.senderId) ||
      str(v2Conv.participantId) ||
      str(v1Sender.phone) ||
      str(v1Sender.phoneNumber) ||
      str(v1Sender.id) ||
      str(v1Msg.from);

    const senderName =
      str(v2Object.senderName) ||
      str(v1Sender.name) ||
      str(v1Sender.displayName) ||
      rawPhone ||
      "Cliente WhatsApp";

    const phone = normalizePhone(rawPhone) || rawPhone || "Desconocido";
    const parsedOrder = parseAmangoWhatsAppOrder(bodyText);

    // Buscar canal por zernio_account_id o fallback al primer canal
    let channelQuery = admin
      .from("channels")
      .select("id, location_id, display_name");

    if (accountId) {
      channelQuery = channelQuery.eq("zernio_account_id", accountId);
    }

    let { data: channel } = await channelQuery.limit(1).maybeSingle();
    if (!channel) {
      const fallback = await admin
        .from("channels")
        .select("id, location_id, display_name")
        .order("created_at")
        .limit(1)
        .maybeSingle();
      channel = fallback.data;
    }

    if (!channel) {
      throw new Error("No existe ningún canal de WhatsApp en la base de datos.");
    }

    // Buscar zona coincidente si el pedido trae barrio
    let matchedZoneId: string | null = null;
    if (parsedOrder?.neighborhood) {
      const { data: locZones } = await admin
        .from("delivery_zones")
        .select("id, name")
        .eq("location_id", channel.location_id);
      const needle = parsedOrder.neighborhood.toLowerCase();
      matchedZoneId =
        (locZones ?? []).find(
          (z) =>
            z.name.toLowerCase().includes(needle) ||
            needle.includes(z.name.toLowerCase()),
        )?.id ?? null;
    }

    // 1. Upsert de contacto en la sede del canal
    const bestName = parsedOrder?.customerName || senderName;
    const { data: contact, error: contactErr } = await admin
      .from("contacts")
      .upsert(
        {
          location_id: channel.location_id,
          phone,
          full_name: bestName,
          ...(parsedOrder?.address ? { default_address: parsedOrder.address } : {}),
          ...(matchedZoneId ? { default_zone_id: matchedZoneId } : {}),
        },
        { onConflict: "location_id,phone" },
      )
      .select("id, full_name")
      .single();

    if (contactErr || !contact) {
      throw contactErr ?? new Error("Error guardando contacto");
    }

    // 2. Buscar o crear conversación
    let convId: string | null = null;
    if (zernioConvId) {
      const { data: existingByZernio } = await admin
        .from("conversations")
        .select("id")
        .eq("zernio_conversation_id", zernioConvId)
        .maybeSingle();
      convId = existingByZernio?.id ?? null;
    }

    if (!convId) {
      const { data: existingByContact } = await admin
        .from("conversations")
        .select("id")
        .eq("contact_id", contact.id)
        .eq("channel_id", channel.id)
        .order("last_message_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      convId = existingByContact?.id ?? null;

      if (convId && zernioConvId) {
        await admin
          .from("conversations")
          .update({ zernio_conversation_id: zernioConvId })
          .eq("id", convId);
      }
    }

    if (!convId) {
      const { data: newConv, error: convErr } = await admin
        .from("conversations")
        .insert({
          location_id: channel.location_id,
          contact_id: contact.id,
          channel_id: channel.id,
          zernio_conversation_id: zernioConvId,
          status: "open",
        })
        .select("id")
        .single();
      if (convErr || !newConv) {
        throw convErr ?? new Error("Error creando conversación");
      }
      convId = newConv.id;
    }

    // 3. Insertar mensaje entrante (el trigger actualiza unread_count y preview)
    const { error: msgErr } = await admin.from("messages").insert({
      conversation_id: convId,
      location_id: channel.location_id,
      direction: "in",
      sender_type: "contact",
      body: bodyText,
      media: Array.isArray(msgObj.attachments)
        ? (msgObj.attachments as never)
        : [],
      zernio_message_id: zernioMsgId,
      status: "received",
    });

    if (msgErr && msgErr.code !== "23505") throw msgErr;

    // Guardar el pedido estructurado detectado en la conversación
    if (parsedOrder) {
      await admin
        .from("conversations")
        .update({ parsed_order: parsedOrder as never })
        .eq("id", convId);
    }

    await admin
      .from("webhook_events")
      .update({ processed_at: new Date().toISOString() })
      .eq("zernio_event_id", eventId);

    void notifyLocationPush({
      locationId: channel.location_id,
      title: `${contact.full_name} · ${channel.display_name}`,
      body: bodyText.slice(0, 110),
      url: `/?chat=${convId}`,
    });

    void flushPendingMetaPurchases();

    return NextResponse.json({ ok: true, conversationId: convId });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error procesando webhook";
    await admin
      .from("webhook_events")
      .update({ error: message })
      .eq("zernio_event_id", eventId);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    status: "ok",
    channel: "whatsapp",
    provider: "zernio",
    apiVersion: 2,
  });
}
