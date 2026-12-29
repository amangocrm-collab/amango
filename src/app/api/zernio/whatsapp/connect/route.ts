import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  isZernioConfigured,
  startWhatsAppConnection,
  type WhatsAppOnboardingMode,
} from "@/lib/zernio";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (!profile?.is_active || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Solo los dueños pueden conectar líneas de WhatsApp." },
      { status: 403 },
    );
  }

  if (!isZernioConfigured()) {
    return NextResponse.json(
      { error: "Falta ZERNIO_API_KEY en el servidor." },
      { status: 500 },
    );
  }

  const body = (await request.json().catch(() => null)) as {
    channelId?: string;
    onboarding?: string;
  } | null;

  const channelId = body?.channelId?.trim();
  if (!channelId) {
    return NextResponse.json({ error: "Falta channelId." }, { status: 400 });
  }

  const onboarding: WhatsAppOnboardingMode =
    body?.onboarding === "api" ? "api" : "business_app";

  // Confirmar que el canal existe
  const { data: channel } = await supabase
    .from("channels")
    .select("id")
    .eq("id", channelId)
    .maybeSingle();

  if (!channel) {
    return NextResponse.json({ error: "Canal no encontrado." }, { status: 404 });
  }

  const redirectUrl = `${request.nextUrl.origin}/api/zernio/whatsapp/callback?channelId=${encodeURIComponent(channelId)}`;

  try {
    const started = await startWhatsAppConnection({ redirectUrl, onboarding });
    return NextResponse.json({
      ok: true,
      authUrl: started.authUrl,
      connectionId: started.connectionId,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "No se pudo iniciar la conexión de WhatsApp en Zernio.",
      },
      { status: 502 },
    );
  }
}
