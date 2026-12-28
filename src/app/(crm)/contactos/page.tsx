import type { Metadata } from "next";
import {
  ContactsView,
  type ContactNoteItem,
  type ContactOrderItem,
  type ContactRow,
} from "@/components/contacts-view";
import type { CatalogProduct, ZoneOption } from "@/components/order-creator-modal";
import {
  getActiveLocation,
  getCurrentUser,
  getVisibleLocations,
} from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Contactos",
};

export default async function ContactosPage() {
  const [user, activeLocation, locations, supabase] = await Promise.all([
    getCurrentUser(),
    getActiveLocation(),
    getVisibleLocations(),
    createClient(),
  ]);

  let query = supabase
    .from("contacts")
    .select(
      "id, location_id, full_name, phone, tags, default_address, default_zone_id, last_message_at, orders_count, total_spent, locations ( name ), conversations ( id )",
    )
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .limit(120);

  if (activeLocation) {
    query = query.eq("location_id", activeLocation.id);
  }

  const [{ data: rawContacts }, { data: rawProducts }, { data: rawZones }] =
    await Promise.all([
      query,
      supabase
        .from("products")
        .select("id, name, size, price, is_available, product_categories ( name, emoji )")
        .order("position"),
      supabase
        .from("delivery_zones")
        .select("id, location_id, name, fee, is_active")
        .order("fee"),
    ]);

  const contacts: ContactRow[] = (rawContacts ?? []).map((c) => ({
    id: c.id,
    location_id: c.location_id,
    location_name: c.locations?.name ?? "Sede",
    full_name: c.full_name,
    phone: c.phone,
    tags: c.tags,
    default_address: c.default_address,
    default_zone_id: c.default_zone_id,
    last_message_at: c.last_message_at,
    orders_count: c.orders_count,
    total_spent: c.total_spent,
    conversation_id: c.conversations?.[0]?.id ?? null,
  }));

  const contactIds = contacts.map((c) => c.id);
  const [{ data: rawNotes }, { data: rawOrders }] = await Promise.all([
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
          .select("id, code, contact_id, total, created_at, pipeline_stages ( name, kind )")
          .in("contact_id", contactIds)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  const notes: ContactNoteItem[] = (rawNotes ?? []).map((n) => ({
    id: n.id,
    contact_id: n.contact_id,
    body: n.body,
    author_name: n.profiles?.full_name || "Equipo",
    created_at: n.created_at,
  }));

  const orders: ContactOrderItem[] = (rawOrders ?? []).map((o) => ({
    id: o.id,
    code: o.code,
    contact_id: o.contact_id,
    stage_name: o.pipeline_stages?.name ?? "Nuevo",
    stage_kind: o.pipeline_stages?.kind ?? "open",
    total: o.total,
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
  const scopeLabel = activeLocation ? activeLocation.name : "Todas las sedes";

  return (
    <ContactsView
      contacts={contacts}
      notes={notes}
      orders={orders}
      products={products}
      zones={zones}
      locations={locations}
      isAdmin={user.role === "admin"}
      scopeLabel={scopeLabel}
    />
  );
}
