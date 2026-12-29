import { NextResponse, type NextRequest } from "next/server";
import { normalizePhone } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { getZernioConnectionState } from "@/lib/zernio";

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const origin = url.origin;
  const channelId = url.searchParams.get("channelId") ?? "";
  const error = url.searchParams.get("error");
  const connectionId = url.searchParams.get("connectionId") ?? "";
  const connectionStatus = url.searchParams.get("connection_status") ?? "";
  const completionToken = url.searchParams.get("completionToken") ?? "";
  const accountIdParam = url.searchParams.get("accountId") ?? "";
  const usernameParam = url.searchParams.get("username") ?? "";

  const backTo = (params: Record<string, string>) => {
    const target = new URL("/ajustes", origin);
    target.searchParams.set("tab", "whatsapp");
    for (const [k, v] of Object.entries(params)) {
      if (v) target.searchParams.set(k, v);
    }
    return NextResponse.redirect(target);
  };

  if (error) {
    return backTo({ wa_error: error });
  }

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) {
    return NextResponse.redirect(new URL("/login", origin));
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (!profile?.is_active || profile.role !== "admin") {
    return NextResponse.redirect(new URL("/", origin));
  }

  if (!channelId) {
    return backTo({ wa_error: "missing_channel" });
  }

  // Si Meta devolvió varios números, mostrar selector en el CRM
  if (connectionStatus === "awaiting_selection" && connectionId) {
    return backTo({
      pick_channel: channelId,
      connectionId,
      completionToken,
    });
  }

  let accountId = accountIdParam;

  if (!accountId && connectionId) {
    try {
      const state = await getZernioConnectionState(connectionId);
      if (state.status === "awaiting_selection") {
        return backTo({
          pick_channel: channelId,
          connectionId,
          completionToken,
        });
      }
      accountId = state.accountIds[0] ?? "";
    } catch {
      return backTo({ wa_error: "connection_lookup_failed" });
    }
  }

  if (!accountId) {
    return backTo({ wa_error: "no_account_returned" });
  }

  const normalizedPhone = normalizePhone(usernameParam);
  const updatePayload: {
    zernio_account_id: string;
    status: "connected";
    phone?: string;
  } = {
    zernio_account_id: accountId,
    status: "connected",
  };
  if (normalizedPhone && normalizedPhone.length >= 8) {
    updatePayload.phone = normalizedPhone;
  }

  const { error: updateErr } = await supabase
    .from("channels")
    .update(updatePayload)
    .eq("id", channelId);

  if (updateErr) {
    return backTo({ wa_error: "save_failed" });
  }

  return backTo({ wa_ok: "1" });
}
