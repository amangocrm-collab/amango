import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fetchZernioWhatsAppChannels, isZernioConfigured } from "@/lib/zernio";

export async function GET() {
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

  if (!profile?.is_active || profile.role !== "admin") {
    return NextResponse.json({ error: "Solo dueños" }, { status: 403 });
  }

  if (!isZernioConfigured()) {
    return NextResponse.json({ configured: false, channels: [] });
  }

  const channels = await fetchZernioWhatsAppChannels();
  return NextResponse.json({ configured: true, channels });
}
