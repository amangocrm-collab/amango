import { NextResponse, type NextRequest } from "next/server";
import { normalizePhone } from "@/lib/format";
import { flushPendingMetaPurchases } from "@/lib/meta-capi";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const ALLOWED_ORIGINS = new Set([
  "https://amangocol.com",
  "https://www.amangocol.com",
  "http://localhost:3000",
  "http://localhost:5500",
  "http://127.0.0.1:5500",
]);

function corsHeaders(origin: string | null) {
  const allow =
    origin && ALLOWED_ORIGINS.has(origin) ? origin : "https://amangocol.com";
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-AMANGO-Order",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders(request.headers.get("origin")),
  });
}

type WebOrderPayload = {
  orderId?: string;
  clientName?: string;
  clientPhone?: string;
  deliveryType?: string;
  paymentMethod?: string;
  subtotal?: number;
  deliveryFee?: number;
  total?: number;
  sede?: string;
  sedeWhatsapp?: string;
  address?: string | null;
  barrio?: string | null;
  items?: Array<{
    id?: string;
    nombre?: string;
    qty?: number;
    precio?: number;
    mods?: string[];
    notes?: string;
  }>;
  fbp?: string | null;
  fbc?: string | null;
  eventSourceUrl?: string | null;
  clientUserAgent?: string | null;
};

/**
 * Recibe los pedidos armados en amangocol.com justo antes de abrir WhatsApp.
 * Guarda la atribución de Meta (_fbp, _fbc, IP, User-Agent, orderId) en Supabase
 * SIN disparar Purchase aún: Purchase solo se envía a Meta CAPI cuando el equipo
 * confirma la venta en el CRM y vence la ventana de 5 minutos.
 */
export async function POST(request: NextRequest) {
  const headers = corsHeaders(request.headers.get("origin"));

  const expectedSecret = process.env.AMANGO_WEB_ORDER_SECRET?.trim();
  const providedSecret = request.headers.get("x-amango-order")?.trim();
  if (expectedSecret && providedSecret !== expectedSecret) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers },
    );
  }

  let body: WebOrderPayload;
  try {
    body = (await request.json()) as WebOrderPayload;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON" },
      { status: 400, headers },
    );
  }

  const orderRef = body.orderId?.trim();
  const phone = normalizePhone(body.clientPhone ?? "");
  if (!orderRef || !phone) {
    return NextResponse.json(
      { error: "orderId y clientPhone son obligatorios." },
      { status: 400, headers },
    );
  }

  const admin = createAdminClient();

  // Resolver sede según nombre o número de WhatsApp de la sede
  const sedeHint = `${body.sede ?? ""} ${body.sedeWhatsapp ?? ""}`.toLowerCase();
  const targetSlug =
    sedeHint.includes("82") || sedeHint.includes("3217576530")
      ? "calle-82"
      : "calle-76";

  const { data: loc } = await admin
    .from("locations")
    .select("id")
    .eq("slug", targetSlug)
    .maybeSingle();

  const locationId =
    loc?.id ??
    (await admin.from("locations").select("id").limit(1).single()).data?.id;

  if (!locationId) {
    return NextResponse.json(
      { error: "No hay sedes configuradas." },
      { status: 500, headers },
    );
  }

  // Buscar zona coincidente si trae barrio
  let matchedZoneId: string | null = null;
  if (body.barrio) {
    const { data: zones } = await admin
      .from("delivery_zones")
      .select("id, name")
      .eq("location_id", locationId);
    const needle = body.barrio.toLowerCase();
    matchedZoneId =
      (zones ?? []).find(
        (z) =>
          z.name.toLowerCase().includes(needle) ||
          needle.includes(z.name.toLowerCase()),
      )?.id ?? null;
  }

  // Pre-registrar o actualizar contacto en la sede
  const { data: contact } = await admin
    .from("contacts")
    .upsert(
      {
        location_id: locationId,
        phone,
        full_name: body.clientName?.trim() || phone,
        ...(body.address ? { default_address: body.address } : {}),
        ...(matchedZoneId ? { default_zone_id: matchedZoneId } : {}),
      },
      { onConflict: "location_id,phone" },
    )
    .select("id")
    .single();

  const forwardedFor = request.headers.get("x-forwarded-for");
  const clientIp =
    forwardedFor?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    null;
  const userAgent =
    body.clientUserAgent || request.headers.get("user-agent") || null;

  const { error: attrErr } = await admin.from("web_order_attributions").upsert(
    {
      order_ref: orderRef,
      location_id: locationId,
      contact_id: contact?.id ?? null,
      phone,
      client_name: body.clientName?.trim() || null,
      fbp: body.fbp || null,
      fbc: body.fbc || null,
      client_ip_address: clientIp,
      client_user_agent: userAgent,
      event_source_url: body.eventSourceUrl || "https://amangocol.com/",
      items: (body.items ?? []) as never,
      subtotal: Math.max(0, Math.round(Number(body.subtotal) || 0)),
      delivery_fee: Math.max(0, Math.round(Number(body.deliveryFee) || 0)),
      total: Math.max(0, Math.round(Number(body.total) || 0)),
      barrio: body.barrio || null,
      address: body.address || null,
      payment_method: body.paymentMethod || null,
    },
    { onConflict: "order_ref" },
  );

  if (attrErr) {
    return NextResponse.json(
      { error: attrErr.message },
      { status: 500, headers },
    );
  }

  // Aprovechar para despachar ventas ya maduras (> 5 min) en segundo plano
  void flushPendingMetaPurchases();

  return NextResponse.json(
    { ok: true, orderRef, tracked: true },
    { status: 200, headers },
  );
}
