import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";

let configured = false;

function ensureVapid(): boolean {
  if (configured) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT ?? "mailto:hola@amangocol.com";
  if (!pub || !priv) return false;
  setVapidDetails(subject, pub, priv);
  configured = true;
  return true;
}

export async function notifyLocationPush(params: {
  locationId: string;
  title: string;
  body: string;
  url: string;
  excludeProfileId?: string;
}) {
  if (!ensureVapid()) return;

  try {
    const admin = createAdminClient();
    const { data: profiles } = await admin
      .from("profiles")
      .select("id")
      .eq("is_active", true)
      .or(`role.eq.admin,location_id.eq.${params.locationId}`);

    const profileIds = (profiles ?? [])
      .map((p) => p.id)
      .filter((id) => id !== params.excludeProfileId);

    if (profileIds.length === 0) return;

    const { data: subs } = await admin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .in("profile_id", profileIds);

    if (!subs?.length) return;

    const payload = JSON.stringify({
      title: params.title,
      body: params.body,
      url: params.url,
    });

    await Promise.allSettled(
      subs.map(async (sub) => {
        try {
          await sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload,
          );
        } catch (err: unknown) {
          const status = (err as { statusCode?: number })?.statusCode;
          if (status === 404 || status === 410) {
            await admin.from("push_subscriptions").delete().eq("id", sub.id);
          }
        }
      }),
    );
  } catch {
    // Las notificaciones push nunca deben romper el flujo principal.
  }
}
