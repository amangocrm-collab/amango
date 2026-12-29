import type { Metadata } from "next";
import Link from "next/link";
import {
  InboxView,
  type InboxConversation,
  type InboxMessage,
  type InboxNote,
  type InboxOrderSummary,
} from "@/components/inbox-view";
import type { CatalogProduct, ZoneOption } from "@/components/order-creator-modal";
import {
  getActiveLocation,
  getCurrentUser,
  getVisibleLocations,
} from "@/lib/auth";
import {
  closeMaturedSoldConversations,
  flushPendingMetaPurchases,
} from "@/lib/meta-capi";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Bandeja",
};

export default async function BandejaPage({
  searchParams,
}: {
  searchParams: Promise<{ chat?: string }>;
}) {
  await closeMaturedSoldConversations().catch(() => {});
  void flushPendingMetaPurchases();

  const [{ chat }, user, activeLocation, locations, supabase] =
    await Promise.all([
      searchParams,
      getCurrentUser(),
      getActiveLocation(),
      getVisibleLocations(),
      createClient(),
    ]);

  let convQuery = supabase
    .from("conversations")
    .select(
      "id, location_id, status, unread_count, last_message_at, last_message_preview, sale_status, sale_marked_at, parsed_order, locations ( name ), channels ( status, zernio_account_id ), contacts ( id, location_id, full_name, phone, tags, default_address, default_zone_id, orders_count, total_spent )",
    )
    .order("last_message_at", { ascending: false })
    .limit(60);

  if (activeLocation) {
    convQuery = convQuery.eq("location_id", activeLocation.id);
  }

  const [
    { data: rawConvs },
    { data: rawProducts },
    { data: rawZones },
    { data: rawChannels },
    { data: rawQuickReplies },
  ] = await Promise.all([
    convQuery,
    supabase
      .from("products")
      .select("id, name, size, price, is_available, product_categories ( name, emoji )")
      .order("position"),
    supabase
      .from("delivery_zones")
      .select("id, location_id, name, fee, is_active")
      .order("fee"),
    supabase.from("channels").select("id, status, zernio_account_id"),
    supabase
      .from("quick_replies")
      .select("id, shortcut, title, body")
      .eq("is_active", true)
      .order("position")
      .order("title"),
  ]);

  const hasConnectedWhatsApp = (rawChannels ?? []).some(
    (ch) => ch.status === "connected" && Boolean(ch.zernio_account_id),
  );

  const conversations: InboxConversation[] = (rawConvs ?? [])
    .filter((c) => Boolean(c.contacts))
    .map((c) => ({
      id: c.id,
      location_id: c.location_id,
      location_name: c.locations?.name ?? "Sede",
      channel_connected: Boolean(c.channels?.zernio_account_id),
      status: c.status,
      unread_count: c.unread_count,
      last_message_at: c.last_message_at,
      last_message_preview: c.last_message_preview,
      sale_status: c.sale_status,
      sale_marked_at: c.sale_marked_at,
      parsed_order:
        (c.parsed_order as InboxConversation["parsed_order"]) ?? null,
      contact: c.contacts!,
    }));

  const convIds = conversations.map((c) => c.id);
  const contactIds = Array.from(new Set(conversations.map((c) => c.contact.id)));

  const [{ data: rawMsgs }, { data: rawNotes }, { data: rawOrders }] =
    await Promise.all([
      convIds.length
        ? supabase
            .from("messages")
            .select("id, conversation_id, direction, sender_type, body, status, created_at")
            .in("conversation_id", convIds)
            .order("created_at", { ascending: true })
        : Promise.resolve({ data: [] }),
      contactIds.length
        ? supabase
            .from("contact_notes")
            .select("id, contact_id, body, created_at, profiles ( full_name )")
            .in("contact_id", contactIds)
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [] }),
      contactIds.length
        ? supabase
            .from("orders")
            .select(
              "id, code, contact_id, total, payment_method, payment_status, created_at, pipeline_stages ( name, kind )",
            )
            .in("contact_id", contactIds)
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [] }),
    ]);

  const messages: InboxMessage[] = rawMsgs ?? [];
  const notes: InboxNote[] = (rawNotes ?? []).map((n) => ({
    id: n.id,
    contact_id: n.contact_id,
    body: n.body,
    author_name: n.profiles?.full_name || "Equipo",
    created_at: n.created_at,
  }));
  const orders: InboxOrderSummary[] = (rawOrders ?? []).map((o) => ({
    id: o.id,
    code: o.code,
    contact_id: o.contact_id,
    stage_name: o.pipeline_stages?.name ?? "Nuevo",
    stage_kind: o.pipeline_stages?.kind ?? "open",
    total: o.total,
    payment_method: o.payment_method,
    payment_status: o.payment_status,
    created_at: o.created_at,
  }));

  const products: CatalogProduct[] = (rawProducts ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    size: p.size,
    price: p.price,
    is_available: p.is_available,
    category_name: p.product_categories?.name ?? "Menú",
    category_emoji: p.product_categories?.emoji ?? "🥭",
  }));

  const zones: ZoneOption[] = rawZones ?? [];

  return (
    <div>
      {user.role === "admin" && !hasConnectedWhatsApp && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-mango/60 bg-soft-yellow px-4 py-2.5 text-xs">
          <p className="font-bold text-brand-deep">
            Conecta los números de WhatsApp de tus sedes directamente desde aquí
            para empezar a recibir mensajes reales.
          </p>
          <Link
            href="/ajustes?tab=whatsapp"
            className="rounded-full bg-brand-mid px-3 py-1.5 font-extrabold text-white transition hover:brightness-105"
          >
            Conectar WhatsApp →
          </Link>
        </div>
      )}

      <InboxView
        conversations={conversations}
        messages={messages}
        notes={notes}
        orders={orders}
        products={products}
        zones={zones}
        quickReplies={rawQuickReplies ?? []}
        locations={locations}
        isAdmin={user.role === "admin"}
        initialChatId={chat ?? null}
      />
    </div>
  );
}
