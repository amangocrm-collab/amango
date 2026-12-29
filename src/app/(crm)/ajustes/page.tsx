import type { Metadata } from "next";
import {
  SettingsView,
  type MetaOrderLog,
  type MetaWebAttributionLog,
  type PendingWhatsAppSelection,
  type SettingsCategory,
  type SettingsChannel,
  type SettingsLocation,
  type SettingsProduct,
  type SettingsProfile,
  type SettingsQuickReply,
  type SettingsTab,
  type SettingsWebhookEvent,
  type SettingsZone,
} from "@/components/settings-view";
import { requireAdmin } from "@/lib/auth";
import { flushPendingMetaPurchases, getMetaCapiConfig } from "@/lib/meta-capi";
import { createClient } from "@/lib/supabase/server";
import { isZernioConfigured } from "@/lib/zernio";

export const metadata: Metadata = {
  title: "Ajustes",
};

export default async function AjustesPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    wa_ok?: string;
    wa_error?: string;
    pick_channel?: string;
    connectionId?: string;
    completionToken?: string;
  }>;
}) {
  await requireAdmin();
  await flushPendingMetaPurchases().catch(() => {});
  const [params, supabase] = await Promise.all([searchParams, createClient()]);

  const [
    { data: rawLocations },
    { data: rawProfiles },
    { data: rawCategories },
    { data: rawProducts },
    { data: rawZones },
    { data: rawChannels },
    { data: rawEvents },
    { data: rawMetaOrders },
    { data: rawWebAttrs },
    { data: rawQuickReplies },
  ] = await Promise.all([
    supabase
      .from("locations")
      .select("id, slug, name, address, phone")
      .order("name"),
    supabase
      .from("profiles")
      .select("id, full_name, email, role, is_active, locations ( name )")
      .order("role")
      .order("full_name"),
    supabase
      .from("product_categories")
      .select("id, name, emoji")
      .order("position"),
    supabase
      .from("products")
      .select(
        "id, category_id, name, size, description, price, is_available, product_categories ( name, emoji )",
      )
      .order("position"),
    supabase
      .from("delivery_zones")
      .select("id, location_id, name, fee, is_active, locations ( name )")
      .order("fee"),
    supabase
      .from("channels")
      .select(
        "id, location_id, display_name, phone, zernio_account_id, status, locations ( name )",
      )
      .order("display_name"),
    supabase
      .from("webhook_events")
      .select("id, zernio_event_id, event_type, processed_at, error, created_at")
      .order("created_at", { ascending: false })
      .limit(15),
    supabase
      .from("orders")
      .select(
        "id, code, total, meta_event_id, meta_purchase_status, meta_purchase_eligible_at, meta_purchase_sent_at, meta_purchase_error, attribution_id, created_at, contacts ( full_name, phone ), locations ( name )",
      )
      .neq("meta_purchase_status", "none")
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("web_order_attributions")
      .select(
        "id, order_ref, client_name, phone, total, fbp, fbc, matched_order_id, created_at, locations ( name )",
      )
      .order("created_at", { ascending: false })
      .limit(15),
    supabase
      .from("quick_replies")
      .select("id, shortcut, title, body, position")
      .order("position")
      .order("title"),
  ]);

  const locations: SettingsLocation[] = rawLocations ?? [];
  const profiles: SettingsProfile[] = (rawProfiles ?? []).map((p) => ({
    id: p.id,
    full_name: p.full_name,
    email: p.email,
    role: p.role,
    is_active: p.is_active,
    location_name: p.locations?.name ?? null,
  }));
  const categories: SettingsCategory[] = rawCategories ?? [];
  const products: SettingsProduct[] = (rawProducts ?? []).map((p) => ({
    id: p.id,
    category_id: p.category_id,
    category_name: p.product_categories?.name ?? "Menú",
    category_emoji: p.product_categories?.emoji ?? "🥭",
    name: p.name,
    size: p.size,
    description: p.description,
    price: p.price,
    is_available: p.is_available,
  }));
  const zones: SettingsZone[] = (rawZones ?? []).map((z) => ({
    id: z.id,
    location_id: z.location_id,
    location_name: z.locations?.name ?? "Sede",
    name: z.name,
    fee: z.fee,
    is_active: z.is_active,
  }));
  const channels: SettingsChannel[] = (rawChannels ?? []).map((c) => ({
    id: c.id,
    location_id: c.location_id,
    location_name: c.locations?.name ?? "Sede",
    display_name: c.display_name,
    phone: c.phone,
    zernio_account_id: c.zernio_account_id,
    status: c.status,
  }));
  const webhookEvents: SettingsWebhookEvent[] = rawEvents ?? [];
  const metaOrders: MetaOrderLog[] = (rawMetaOrders ?? []).map((o) => ({
    id: o.id,
    code: o.code,
    total: o.total,
    meta_event_id: o.meta_event_id,
    meta_purchase_status: o.meta_purchase_status,
    meta_purchase_eligible_at: o.meta_purchase_eligible_at,
    meta_purchase_sent_at: o.meta_purchase_sent_at,
    meta_purchase_error: o.meta_purchase_error,
    has_web_attribution: Boolean(o.attribution_id),
    contact_name: o.contacts?.full_name ?? "Cliente",
    location_name: o.locations?.name ?? "Sede",
  }));
  const webAttributions: MetaWebAttributionLog[] = (rawWebAttrs ?? []).map(
    (a) => ({
      id: a.id,
      order_ref: a.order_ref,
      client_name: a.client_name ?? a.phone,
      phone: a.phone,
      total: a.total,
      has_fbp: Boolean(a.fbp),
      has_fbc: Boolean(a.fbc),
      matched: Boolean(a.matched_order_id),
      location_name: a.locations?.name ?? "Sede",
      created_at: a.created_at,
    }),
  );
  const quickReplies: SettingsQuickReply[] = rawQuickReplies ?? [];
  const metaConfig = getMetaCapiConfig();

  const initialTab: SettingsTab =
    params.tab === "menu" ||
    params.tab === "zonas" ||
    params.tab === "general" ||
    params.tab === "meta" ||
    params.tab === "respuestas" ||
    params.tab === "whatsapp"
      ? params.tab
      : "whatsapp";

  const pendingSelection: PendingWhatsAppSelection | null =
    params.pick_channel && params.connectionId
      ? {
          channelId: params.pick_channel,
          connectionId: params.connectionId,
          completionToken: params.completionToken ?? "",
        }
      : null;

  return (
    <SettingsView
      locations={locations}
      profiles={profiles}
      categories={categories}
      products={products}
      zones={zones}
      channels={channels}
      webhookEvents={webhookEvents}
      zernioConfigured={isZernioConfigured()}
      webhookSecretConfigured={Boolean(process.env.ZERNIO_WEBHOOK_SECRET)}
      metaPixelId={metaConfig.pixelId}
      metaCapiMode={metaConfig.mode}
      metaOrders={metaOrders}
      webAttributions={webAttributions}
      quickReplies={quickReplies}
      initialTab={initialTab}
      waOk={params.wa_ok === "1"}
      waError={params.wa_error ?? null}
      pendingSelection={pendingSelection}
    />
  );
}
