import "server-only";
import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

function sha256Meta(value: string | null | undefined): string | null {
  if (!value) return null;
  const cleaned = value.trim().toLowerCase();
  if (!cleaned) return null;
  return createHash("sha256").update(cleaned).digest("hex");
}

/** Normaliza teléfono colombiano a dígitos E.164 sin '+' (ej. 573162423358) para Meta CAPI. */
function normalizeMetaPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length === 10 && digits.startsWith("3")) return `57${digits}`;
  if (digits.startsWith("57") && digits.length >= 12) return digits;
  return digits;
}

export function getMetaCapiConfig() {
  const pixelId = process.env.META_PIXEL_ID || "2801576410210224";
  const directToken = process.env.META_CAPI_TOKEN?.trim() || null;
  const proxyUrl =
    process.env.META_CAPI_PROXY_URL?.trim() ||
    "https://amango-meta.amango.workers.dev/";
  const testEventCode = process.env.META_TEST_EVENT_CODE?.trim() || null;

  return {
    pixelId,
    mode: directToken ? ("direct" as const) : proxyUrl ? ("proxy" as const) : ("none" as const),
    directToken,
    proxyUrl,
    testEventCode,
  };
}

export type MetaDispatchResult = {
  orderId: string;
  sent: boolean;
  skipped?: string;
  error?: string;
  eventId?: string;
};

/**
 * Envía el evento `Purchase` a Meta Conversions API para un pedido confirmado.
 * Solo envía si:
 * 1) El pedido sigue en etapa `won` (Entregado / Venta confirmada).
 * 2) Ya venció la ventana de 5 minutos (`meta_purchase_eligible_at <= now`), salvo `force: true`.
 * 3) El claim atómico de estado (`pending`/`failed` -> `sending`) evita duplicados.
 */
export async function dispatchMetaPurchaseForOrder(
  orderId: string,
  options?: { force?: boolean; allowFailed?: boolean },
): Promise<MetaDispatchResult> {
  const config = getMetaCapiConfig();
  if (config.mode === "none") {
    return { orderId, sent: false, error: "Meta CAPI no configurado." };
  }

  const admin = createAdminClient();
  const allowedStatuses = options?.allowFailed
    ? ["pending", "failed"]
    : ["pending"];

  let claimQuery = admin
    .from("orders")
    .update({ meta_purchase_status: "sending", meta_purchase_error: null })
    .eq("id", orderId)
    .in("meta_purchase_status", allowedStatuses as never);

  if (!options?.force) {
    claimQuery = claimQuery.lte(
      "meta_purchase_eligible_at",
      new Date().toISOString(),
    );
  }

  const { data: claimed } = await claimQuery.select("id").maybeSingle();
  if (!claimed) {
    return { orderId, sent: false, skipped: "not_eligible_or_already_sent" };
  }

  const { data: order, error: loadErr } = await admin
    .from("orders")
    .select(
      "id, code, location_id, total, created_at, closed_at, attribution_id, meta_event_id, pipeline_stages ( kind ), contacts ( id, full_name, phone ), order_items ( product_id, product_name, quantity, unit_price )",
    )
    .eq("id", orderId)
    .single();

  if (loadErr || !order) {
    await admin
      .from("orders")
      .update({
        meta_purchase_status: "failed",
        meta_purchase_error: loadErr?.message ?? "Pedido no encontrado",
      })
      .eq("id", orderId);
    return { orderId, sent: false, error: "Pedido no encontrado" };
  }

  // Si el pedido ya no está en etapa ganada, cancelar envío a Meta
  if (order.pipeline_stages?.kind !== "won") {
    await admin
      .from("orders")
      .update({
        meta_purchase_status: "none",
        meta_purchase_eligible_at: null,
      })
      .eq("id", orderId);
    return { orderId, sent: false, skipped: "order_not_won" };
  }

  // Buscar atribución web enlazada o la más reciente de ese cliente (últimas 72h)
  let attribution: {
    id: string;
    order_ref: string;
    fbp: string | null;
    fbc: string | null;
    client_ip_address: string | null;
    client_user_agent: string | null;
    event_source_url: string | null;
  } | null = null;

  if (order.attribution_id) {
    const { data } = await admin
      .from("web_order_attributions")
      .select(
        "id, order_ref, fbp, fbc, client_ip_address, client_user_agent, event_source_url",
      )
      .eq("id", order.attribution_id)
      .maybeSingle();
    attribution = data;
  } else if (order.contacts?.phone) {
    const cutoff = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString();
    const { data } = await admin
      .from("web_order_attributions")
      .select(
        "id, order_ref, fbp, fbc, client_ip_address, client_user_agent, event_source_url",
      )
      .eq("location_id", order.location_id)
      .eq("phone", order.contacts.phone)
      .is("matched_order_id", null)
      .gte("created_at", cutoff)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (data) {
      attribution = data;
      await Promise.all([
        admin
          .from("orders")
          .update({ attribution_id: data.id, meta_event_id: data.order_ref })
          .eq("id", order.id),
        admin
          .from("web_order_attributions")
          .update({ matched_order_id: order.id })
          .eq("id", data.id),
      ]);
    }
  }

  const eventId = order.meta_event_id || attribution?.order_ref || order.code;
  const fullName = (order.contacts?.full_name ?? "").trim();
  const nameParts = fullName.split(/\s+/).filter(Boolean);
  const firstNameHash = sha256Meta(nameParts[0]);
  const lastNameHash =
    nameParts.length > 1 ? sha256Meta(nameParts.slice(1).join(" ")) : null;
  const phoneHash = sha256Meta(normalizeMetaPhone(order.contacts?.phone));
  const cityHash = sha256Meta("barranquilla");
  const countryHash = sha256Meta("co");

  const userData: Record<string, unknown> = {
    ...(phoneHash ? { ph: [phoneHash] } : {}),
    ...(firstNameHash ? { fn: [firstNameHash] } : {}),
    ...(lastNameHash ? { ln: [lastNameHash] } : {}),
    ...(cityHash ? { ct: [cityHash] } : {}),
    ...(countryHash ? { country: [countryHash] } : {}),
    ...(attribution?.fbp ? { fbp: attribution.fbp } : {}),
    ...(attribution?.fbc ? { fbc: attribution.fbc } : {}),
    ...(attribution?.client_ip_address
      ? { client_ip_address: attribution.client_ip_address }
      : {}),
    ...(attribution?.client_user_agent
      ? { client_user_agent: attribution.client_user_agent }
      : {}),
  };

  const items = order.order_items ?? [];
  const contents = items.map((it) => ({
    id: it.product_id || it.product_name,
    quantity: it.quantity,
    item_price: it.unit_price,
  }));

  const eventTime = Math.floor(
    new Date(order.closed_at || order.created_at).getTime() / 1000,
  );

  const payload: Record<string, unknown> = {
    data: [
      {
        event_name: "Purchase",
        event_time: eventTime,
        action_source: attribution ? "website" : "business_messaging",
        event_source_url:
          attribution?.event_source_url || "https://amangocol.com/",
        event_id: eventId,
        user_data: userData,
        custom_data: {
          currency: "COP",
          value: order.total,
          order_id: eventId,
          content_type: "product",
          content_ids: contents.map((c) => c.id),
          contents,
          num_items: items.reduce((s, it) => s + it.quantity, 0) || 1,
        },
      },
    ],
    ...(config.testEventCode ? { test_event_code: config.testEventCode } : {}),
  };

  const endpoint =
    config.mode === "direct"
      ? `https://graph.facebook.com/v21.0/${config.pixelId}/events?access_token=${encodeURIComponent(config.directToken!)}`
      : config.proxyUrl;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const bodyJson = (await res.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;

    if (!res.ok || bodyJson.error) {
      const errMsg =
        typeof bodyJson.error === "object" && bodyJson.error !== null
          ? String((bodyJson.error as { message?: string }).message ?? `HTTP ${res.status}`)
          : String(bodyJson.error ?? `HTTP ${res.status}`);

      await admin
        .from("orders")
        .update({
          meta_purchase_status: "failed",
          meta_purchase_response: bodyJson as never,
          meta_purchase_error: errMsg,
        })
        .eq("id", orderId);

      return { orderId, sent: false, error: errMsg, eventId };
    }

    await admin
      .from("orders")
      .update({
        meta_event_id: eventId,
        meta_purchase_status: "sent",
        meta_purchase_sent_at: new Date().toISOString(),
        meta_purchase_response: bodyJson as never,
        meta_purchase_error: null,
      })
      .eq("id", orderId);

    return { orderId, sent: true, eventId };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Error de red con Meta";
    await admin
      .from("orders")
      .update({
        meta_purchase_status: "failed",
        meta_purchase_error: errMsg,
      })
      .eq("id", orderId);
    return { orderId, sent: false, error: errMsg, eventId };
  }
}

/**
 * Cierra automáticamente cualquier conversación marcada como vendida cuya
 * ventana de 5 minutos ya venció (open -> closed).
 */
export async function closeMaturedSoldConversations(): Promise<number> {
  const admin = createAdminClient();
  const cutoff = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  const { data } = await admin
    .from("conversations")
    .update({ status: "closed" })
    .eq("sale_status", "sold")
    .neq("status", "closed")
    .lte("sale_marked_at", cutoff)
    .select("id");
  return data?.length ?? 0;
}

/**
 * Envía en lote todos los pedidos confirmados cuya ventana de 5 minutos ya venció
 * y cierra automáticamente sus conversaciones.
 */
export async function flushPendingMetaPurchases(options?: {
  retryFailed?: boolean;
}): Promise<{ checked: number; sent: number; failed: number; closed: number }> {
  const closed = await closeMaturedSoldConversations().catch(() => 0);

  const config = getMetaCapiConfig();
  if (config.mode === "none") return { checked: 0, sent: 0, failed: 0, closed };

  const admin = createAdminClient();
  const statuses = options?.retryFailed ? ["pending", "failed"] : ["pending"];

  const { data: dueOrders } = await admin
    .from("orders")
    .select("id")
    .in("meta_purchase_status", statuses as never)
    .lte("meta_purchase_eligible_at", new Date().toISOString())
    .order("meta_purchase_eligible_at", { ascending: true })
    .limit(25);

  if (!dueOrders?.length) return { checked: 0, sent: 0, failed: 0, closed };

  let sent = 0;
  let failed = 0;
  for (const row of dueOrders) {
    const r = await dispatchMetaPurchaseForOrder(row.id, {
      allowFailed: options?.retryFailed,
    });
    if (r.sent) sent++;
    else if (r.error) failed++;
  }

  return { checked: dueOrders.length, sent, failed, closed };
}
