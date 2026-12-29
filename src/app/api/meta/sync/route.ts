import { NextResponse, type NextRequest } from "next/server";
import {
  dispatchMetaPurchaseForOrder,
  flushPendingMetaPurchases,
} from "@/lib/meta-capi";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (!profile?.is_active) {
    return NextResponse.json({ error: "Cuenta inactiva" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    orderId?: string;
    retryFailed?: boolean;
    force?: boolean;
  };

  // Envío o reintento de un pedido puntual (solo dueños)
  if (body.orderId) {
    if (profile.role !== "admin") {
      return NextResponse.json({ error: "Solo dueños" }, { status: 403 });
    }
    const res = await dispatchMetaPurchaseForOrder(body.orderId, {
      force: Boolean(body.force),
      allowFailed: true,
    });
    return NextResponse.json({ ok: res.sent || Boolean(res.skipped), ...res });
  }

  const summary = await flushPendingMetaPurchases({
    retryFailed: profile.role === "admin" && Boolean(body.retryFailed),
  });

  return NextResponse.json({ ok: true, ...summary });
}
