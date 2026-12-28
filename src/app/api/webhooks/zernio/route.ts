import { NextResponse, type NextRequest } from "next/server";
import { normalizePhone } from "@/lib/format";
import { notifyLocationPush } from "@/lib/push";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyZernioSignature } from "@/lib/zernio";

export const runtime = "nodejs";

type UnknownRecord = Record<string, unknown>;

function str(val: unknown): string {
  return typeof val === "string" ? val : "";
}

/**
 * Webhook de entrada de Zernio (WhatsApp).
 * 1. Valida firma HMAC-SHA256 (`X-Zernio-Signature`).
 * 2. Deduplica por `X-Zernio-Event-Id` en `webhook_events`.
 * 3. Crea/actualiza contacto, conversación y mensaje, y dispara push a la sede.
 */
export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-zernio-signature");

  if (!verifyZernioSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: UnknownRecord;
  try {
    payload = JSON.parse(rawBody) as UnknownRecord;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const eventId =
    request.headers.get("x-zernio-event-id") ||
    str(payload.id) ||
    crypto.randomUUID();
  const eventType =
    request.headers.get("x-zernio-event") || str(payload.event) || "unknown";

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
    const msgObj = (payload.message ?? payload.data ?? {}) as UnknownRecord;
    const senderObj = (msgObj.sender ?? payload.sender ?? {}) as UnknownRecord;
    const convObj = (payload.conversation ?? msgObj.conversation ?? {}) as UnknownRecord;

    const platform = (
      str(msgObj.platform) ||
      str(convObj.platform) ||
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
      str(payload.accountId) ||
      str(msgObj.accountId) ||
      str(convObj.accountId);
    const zernioConvId =
      str(convObj.id) ||
      str(msgObj.conversationId) ||
      str(payload.conversationId) ||
      null;
    const zernioMsgId =
      str(msgObj.id) || str(msgObj.messageId) || eventId;
    const bodyText =
      str(msgObj.text) || str(msgObj.body) || str(msgObj.content) || "[Archivo adjunto]";
    const rawPhone =
      str(senderObj.phone) ||
      str(senderObj.phoneNumber) ||
      str(senderObj.id) ||
      str(msgObj.from);
    const senderName =
      str(senderObj.name) || str(senderObj.displayName) || rawPhone || "Cliente WhatsApp";

    const phone = normalizePhone(rawPhone) || rawPhone;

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

    // 1. Upsert de contacto en la sede del canal
    const { data: contact, error: contactErr } = await admin
      .from("contacts")
      .upsert(
        {
          location_id: channel.location_id,
          phone,
          full_name: senderName,
        },
        { onConflict: "location_id,phone" },
      )
      .select("id, full_name")
      .single();

    if (contactErr || !contact) throw contactErr ?? new Error("Error guardando contacto");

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
      if (convErr || !newConv) throw convErr ?? new Error("Error creando conversación");
      convId = newConv.id;
    }

    // 3. Insertar mensaje entrante (el trigger actualiza unread_count y preview)
    const { error: msgErr } = await admin.from("messages").insert({
      conversation_id: convId,
      location_id: channel.location_id,
      direction: "in",
      sender_type: "contact",
      body: bodyText,
      media: Array.isArray(msgObj.attachments) ? (msgObj.attachments as never) : [],
      zernio_message_id: zernioMsgId,
      status: "received",
    });

    if (msgErr && msgErr.code !== "23505") throw msgErr;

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

    return NextResponse.json({ ok: true, conversationId: convId });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error procesando webhook";
    await admin
      .from("webhook_events")
      .update({ error: message })
      .eq("zernio_event_id", eventId);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ status: "ok", channel: "whatsapp", provider: "zernio" });
}
