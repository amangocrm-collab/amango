import { NextResponse, type NextRequest } from "next/server";
import { normalizePhone } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import {
  completeZernioWhatsAppSelection,
  getZernioConnectionState,
} from "@/lib/zernio";

async function requireAdminApi() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return { supabase, ok: false as const, status: 401 };

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (!profile?.is_active || profile.role !== "admin") {
    return { supabase, ok: false as const, status: 403 };
  }
  return { supabase, ok: true as const };
}

export async function GET(request: NextRequest) {
  const auth = await requireAdminApi();
  if (!auth.ok) {
    return NextResponse.json({ error: "No autorizado" }, { status: auth.status });
  }

  const connectionId = request.nextUrl.searchParams.get("connectionId") ?? "";
  if (!connectionId) {
    return NextResponse.json({ error: "Falta connectionId" }, { status: 400 });
  }

  try {
    const state = await getZernioConnectionState(connectionId);
    return NextResponse.json({ ok: true, ...state });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Error consultando opciones de WhatsApp.",
      },
      { status: 502 },
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminApi();
  if (!auth.ok) {
    return NextResponse.json({ error: "No autorizado" }, { status: auth.status });
  }

  const body = (await request.json().catch(() => null)) as {
    channelId?: string;
    connectionId?: string;
    optionId?: string;
    completionToken?: string;
  } | null;

  if (!body?.channelId || !body?.connectionId || !body?.optionId) {
    return NextResponse.json(
      { error: "Faltan datos para completar la conexión." },
      { status: 400 },
    );
  }

  try {
    const completed = await completeZernioWhatsAppSelection({
      connectionId: body.connectionId,
      optionId: body.optionId,
      completionToken: body.completionToken,
    });

    const normalizedPhone = completed.phone
      ? normalizePhone(completed.phone)
      : "";

    const { error } = await auth.supabase
      .from("channels")
      .update({
        zernio_account_id: completed.accountId,
        status: "connected",
        ...(normalizedPhone.length >= 8 ? { phone: normalizedPhone } : {}),
      })
      .eq("id", body.channelId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      accountId: completed.accountId,
      phone: completed.phone,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "No se pudo enlazar el número seleccionado.",
      },
      { status: 502 },
    );
  }
}
