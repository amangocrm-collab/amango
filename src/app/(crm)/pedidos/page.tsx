import type { Metadata } from "next";
import type {
  CatalogProduct,
  ContactOption,
  ZoneOption,
} from "@/components/order-creator-modal";
import {
  OrdersPipeline,
  type OrderCardRow,
  type PipelineStage,
} from "@/components/orders-pipeline";
import {
  getActiveLocation,
  getCurrentUser,
  getVisibleLocations,
} from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Pedidos",
};

export default async function PedidosPage() {
  const [user, activeLocation, locations, supabase] = await Promise.all([
    getCurrentUser(),
    getActiveLocation(),
    getVisibleLocations(),
    createClient(),
  ]);

  let ordersQuery = supabase
    .from("orders")
    .select(
      "id, code, location_id, stage_id, conversation_id, contact_id, fulfillment, address, delivery_zone_id, delivery_fee, subtotal, total, payment_method, payment_status, notes, created_at, locations ( name ), contacts ( full_name, phone ), delivery_zones ( name ), order_items ( id, product_name, quantity, unit_price, notes )",
    )
    .order("created_at", { ascending: false })
    .limit(120);

  let contactsQuery = supabase
    .from("contacts")
    .select("id, location_id, full_name, phone, default_address, default_zone_id")
    .order("full_name");

  if (activeLocation) {
    ordersQuery = ordersQuery.eq("location_id", activeLocation.id);
    contactsQuery = contactsQuery.eq("location_id", activeLocation.id);
  }

  const [
    { data: rawOrders },
    { data: rawStages },
    { data: rawContacts },
    { data: rawProducts },
    { data: rawZones },
  ] = await Promise.all([
    ordersQuery,
    supabase.from("pipeline_stages").select("*").order("position"),
    contactsQuery,
    supabase
      .from("products")
      .select("id, name, size, price, is_available, product_categories ( name, emoji )")
      .order("position"),
    supabase
      .from("delivery_zones")
      .select("id, location_id, name, fee, is_active")
      .order("fee"),
  ]);

  const orders: OrderCardRow[] = (rawOrders ?? []).map((o) => ({
    id: o.id,
    code: o.code,
    location_id: o.location_id,
    location_name: o.locations?.name ?? "Sede",
    stage_id: o.stage_id,
    conversation_id: o.conversation_id,
    contact_id: o.contact_id,
    contact_name: o.contacts?.full_name ?? "Cliente",
    contact_phone: o.contacts?.phone ?? "",
    fulfillment: o.fulfillment,
    address: o.address,
    delivery_zone_id: o.delivery_zone_id,
    delivery_zone_name: o.delivery_zones?.name ?? null,
    delivery_fee: o.delivery_fee,
    subtotal: o.subtotal,
    total: o.total,
    payment_method: o.payment_method,
    payment_status: o.payment_status,
    notes: o.notes,
    created_at: o.created_at,
    items: o.order_items ?? [],
  }));

  const stages: PipelineStage[] = rawStages ?? [];
  const contacts: ContactOption[] = rawContacts ?? [];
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
  const scopeLabel = activeLocation ? activeLocation.name : "Todas las sedes";

  return (
    <OrdersPipeline
      orders={orders}
      stages={stages}
      contacts={contacts}
      products={products}
      zones={zones}
      locations={locations}
      isAdmin={user.role === "admin"}
      scopeLabel={scopeLabel}
    />
  );
}
