"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser, requireAdmin } from "@/lib/auth";
import type { Database } from "@/lib/database.types";
import { normalizePhone } from "@/lib/format";
import { notifyLocationPush } from "@/lib/push";
import { createClient } from "@/lib/supabase/server";
import { sendWhatsAppMessage } from "@/lib/zernio";

type ConversationStatus = Database["public"]["Enums"]["conversation_status"];
type FulfillmentType = Database["public"]["Enums"]["fulfillment_type"];
type PaymentMethodType = Database["public"]["Enums"]["payment_method_type"];
type PaymentStatusType = Database["public"]["Enums"]["payment_status_type"];

export type ActionResult<T = undefined> =
  | { ok: true; data?: T; warning?: string }
  | { ok: false; error: string };

// ===========================================================================
// Bandeja y Mensajes (Fases 3 y 5)
// ===========================================================================

export async function markConversationReadAction(conversationId: string) {
  await getCurrentUser();
  const supabase = await createClient();
  await supabase
    .from("conversations")
    .update({ unread_count: 0 })
    .eq("id", conversationId);
  revalidatePath("/");
}

export async function updateConversationStatusAction(
  conversationId: string,
  status: ConversationStatus,
): Promise<ActionResult> {
  await getCurrentUser();
  const supabase = await createClient();
  const { error } = await supabase
    .from("conversations")
    .update({ status })
    .eq("id", conversationId);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/");
  return { ok: true };
}

export async function sendMessageAction(input: {
  conversationId: string;
  body: string;
}): Promise<ActionResult<{ id: string }>> {
  const user = await getCurrentUser();
  const body = input.body.trim();
  if (!body) return { ok: false, error: "Escribe un mensaje antes de enviar." };

  const supabase = await createClient();

  const { data: conv, error: convErr } = await supabase
    .from("conversations")
    .select(
      "id, location_id, zernio_conversation_id, contacts ( phone ), channels ( zernio_account_id )",
    )
    .eq("id", input.conversationId)
    .single();

  if (convErr || !conv) {
    return { ok: false, error: "Conversación no encontrada." };
  }

  const recipientPhone = conv.contacts?.phone ?? "";
  const zernioAccountId = conv.channels?.zernio_account_id ?? null;

  const sendRes = await sendWhatsAppMessage({
    zernioAccountId,
    zernioConversationId: conv.zernio_conversation_id,
    recipientPhone,
    body,
  });

  if (
    sendRes.zernioConversationId &&
    sendRes.zernioConversationId !== conv.zernio_conversation_id
  ) {
    await supabase
      .from("conversations")
      .update({ zernio_conversation_id: sendRes.zernioConversationId })
      .eq("id", conv.id);
  }

  const status =
    sendRes.mode === "zernio"
      ? "sent"
      : sendRes.mode === "local"
        ? "local"
        : "failed";

  const { data: inserted, error: msgErr } = await supabase
    .from("messages")
    .insert({
      conversation_id: conv.id,
      location_id: conv.location_id,
      direction: "out",
      sender_type: "staff",
      sender_profile_id: user.id,
      body,
      zernio_message_id: sendRes.zernioMessageId ?? null,
      status,
    })
    .select("id")
    .single();

  if (msgErr || !inserted) {
    return { ok: false, error: msgErr?.message ?? "No se pudo guardar el mensaje." };
  }

  revalidatePath("/");
  revalidatePath("/inicio");

  if (sendRes.mode === "error") {
    return {
      ok: true,
      data: { id: inserted.id },
      warning: `Guardado en el CRM, pero Zernio respondió error: ${sendRes.error}`,
    };
  }
  return { ok: true, data: { id: inserted.id } };
}

export async function createContactAndChatAction(input: {
  locationId: string;
  fullName: string;
  phone: string;
  address?: string;
}): Promise<ActionResult<{ conversationId: string; contactId: string }>> {
  const user = await getCurrentUser();
  const targetLocation =
    user.role === "admin" ? input.locationId : (user.location?.id ?? "");

  const phone = normalizePhone(input.phone);
  const fullName = input.fullName.trim();
  if (!targetLocation) return { ok: false, error: "Selecciona una sede." };
  if (!phone || phone.length < 8) {
    return { ok: false, error: "Ingresa un número de WhatsApp válido." };
  }

  const supabase = await createClient();

  // Buscar o crear contacto
  let { data: contact } = await supabase
    .from("contacts")
    .select("id")
    .eq("location_id", targetLocation)
    .eq("phone", phone)
    .maybeSingle();

  if (!contact) {
    const { data: created, error: cErr } = await supabase
      .from("contacts")
      .insert({
        location_id: targetLocation,
        full_name: fullName || phone,
        phone,
        default_address: input.address?.trim() || null,
      })
      .select("id")
      .single();
    if (cErr || !created) {
      return { ok: false, error: cErr?.message ?? "Error creando el contacto." };
    }
    contact = created;
  }

  // Buscar conversación activa o crear una nueva
  let { data: conv } = await supabase
    .from("conversations")
    .select("id")
    .eq("contact_id", contact.id)
    .eq("location_id", targetLocation)
    .order("last_message_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!conv) {
    const { data: channel } = await supabase
      .from("channels")
      .select("id")
      .eq("location_id", targetLocation)
      .limit(1)
      .single();

    if (!channel) {
      return { ok: false, error: "No hay canal de WhatsApp configurado para esta sede." };
    }

    const { data: createdConv, error: convErr } = await supabase
      .from("conversations")
      .insert({
        location_id: targetLocation,
        contact_id: contact.id,
        channel_id: channel.id,
        assigned_to: user.id,
        status: "open",
        last_message_preview: "Conversación iniciada manualmente",
      })
      .select("id")
      .single();

    if (convErr || !createdConv) {
      return { ok: false, error: convErr?.message ?? "Error creando la conversación." };
    }
    conv = createdConv;
  }

  revalidatePath("/");
  revalidatePath("/contactos");
  return { ok: true, data: { conversationId: conv.id, contactId: contact.id } };
}

// ===========================================================================
// Contactos y Notas (Fase 3)
// ===========================================================================

export async function updateContactAction(input: {
  contactId: string;
  fullName: string;
  phone: string;
  defaultAddress: string;
  defaultZoneId: string | null;
  tags: string[];
}): Promise<ActionResult> {
  await getCurrentUser();
  const phone = normalizePhone(input.phone);
  if (!phone) return { ok: false, error: "El teléfono es obligatorio." };

  const cleanTags = Array.from(
    new Set(
      input.tags
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
    ),
  );

  const supabase = await createClient();
  const { error } = await supabase
    .from("contacts")
    .update({
      full_name: input.fullName.trim() || phone,
      phone,
      default_address: input.defaultAddress.trim() || null,
      default_zone_id: input.defaultZoneId || null,
      tags: cleanTags,
    })
    .eq("id", input.contactId);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/");
  revalidatePath("/contactos");
  return { ok: true };
}

export async function addContactNoteAction(input: {
  contactId: string;
  locationId: string;
  body: string;
}): Promise<ActionResult> {
  const user = await getCurrentUser();
  const body = input.body.trim();
  if (!body) return { ok: false, error: "Escribe una nota." };

  const supabase = await createClient();
  const { error } = await supabase.from("contact_notes").insert({
    contact_id: input.contactId,
    location_id: input.locationId,
    author_id: user.id,
    body,
  });

  if (error) return { ok: false, error: error.message };
  revalidatePath("/");
  revalidatePath("/contactos");
  return { ok: true };
}

export async function deleteContactNoteAction(noteId: string): Promise<ActionResult> {
  await getCurrentUser();
  const supabase = await createClient();
  const { error } = await supabase.from("contact_notes").delete().eq("id", noteId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/");
  revalidatePath("/contactos");
  return { ok: true };
}

// ===========================================================================
// Pedidos y Pipeline (Fase 4)
// ===========================================================================

export async function createOrderAction(input: {
  contactId: string;
  conversationId?: string | null;
  locationId: string;
  fulfillment: FulfillmentType;
  address?: string;
  deliveryZoneId?: string | null;
  paymentMethod: PaymentMethodType;
  paymentStatus: PaymentStatusType;
  notes?: string;
  items: Array<{ productId: string; quantity: number; notes?: string }>;
}): Promise<ActionResult<{ id: string; code: string }>> {
  const user = await getCurrentUser();
  const targetLocation =
    user.role === "admin" ? input.locationId : (user.location?.id ?? "");

  if (!targetLocation) return { ok: false, error: "Sede inválida." };
  if (!input.items.length) {
    return { ok: false, error: "Agrega al menos un producto al pedido." };
  }

  const supabase = await createClient();

  const productIds = input.items.map((i) => i.productId);
  const [{ data: products }, { data: firstStage }, { data: zone }] =
    await Promise.all([
      supabase
        .from("products")
        .select("id, name, price")
        .in("id", productIds),
      supabase
        .from("pipeline_stages")
        .select("id")
        .order("position", { ascending: true })
        .limit(1)
        .single(),
      input.fulfillment === "delivery" && input.deliveryZoneId
        ? supabase
            .from("delivery_zones")
            .select("id, fee")
            .eq("id", input.deliveryZoneId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

  if (!firstStage) return { ok: false, error: "No hay etapas configuradas." };
  const prodMap = new Map((products ?? []).map((p) => [p.id, p]));

  const resolvedItems = input.items
    .filter((it) => it.quantity > 0 && prodMap.has(it.productId))
    .map((it) => {
      const p = prodMap.get(it.productId)!;
      return {
        product_id: p.id,
        product_name: p.name,
        quantity: it.quantity,
        unit_price: p.price,
        notes: it.notes?.trim() || null,
      };
    });

  if (!resolvedItems.length) {
    return { ok: false, error: "Los productos seleccionados no son válidos." };
  }

  const deliveryFee = input.fulfillment === "delivery" ? (zone?.fee ?? 0) : 0;

  const { data: order, error: oErr } = await supabase
    .from("orders")
    .insert({
      contact_id: input.contactId,
      conversation_id: input.conversationId ?? null,
      location_id: targetLocation,
      stage_id: firstStage.id,
      assigned_to: user.id,
      fulfillment: input.fulfillment,
      address:
        input.fulfillment === "delivery" ? (input.address?.trim() || null) : null,
      delivery_zone_id:
        input.fulfillment === "delivery" ? (zone?.id ?? null) : null,
      delivery_fee: deliveryFee,
      payment_method: input.paymentMethod,
      payment_status: input.paymentStatus,
      notes: input.notes?.trim() || null,
    })
    .select("id, code")
    .single();

  if (oErr || !order) {
    return { ok: false, error: oErr?.message ?? "No se pudo crear el pedido." };
  }

  const { error: itemsErr } = await supabase.from("order_items").insert(
    resolvedItems.map((it) => ({
      ...it,
      order_id: order.id,
      location_id: targetLocation,
    })),
  );

  if (itemsErr) {
    return { ok: false, error: itemsErr.message };
  }

  // Guardar dirección y zona habitual en el contacto si no tenía
  if (input.fulfillment === "delivery" && (input.address?.trim() || zone?.id)) {
    await supabase
      .from("contacts")
      .update({
        ...(input.address?.trim() ? { default_address: input.address.trim() } : {}),
        ...(zone?.id ? { default_zone_id: zone.id } : {}),
      })
      .eq("id", input.contactId);
  }

  void notifyLocationPush({
    locationId: targetLocation,
    title: `Nuevo pedido ${order.code}`,
    body: `${resolvedItems.length} producto(s) registrado(s) en el pipeline.`,
    url: "/pedidos",
    excludeProfileId: user.id,
  });

  revalidatePath("/");
  revalidatePath("/pedidos");
  revalidatePath("/contactos");
  revalidatePath("/inicio");
  return { ok: true, data: order };
}

export async function moveOrderStageAction(
  orderId: string,
  stageId: string,
): Promise<ActionResult> {
  await getCurrentUser();
  const supabase = await createClient();
  const { error } = await supabase
    .from("orders")
    .update({ stage_id: stageId })
    .eq("id", orderId);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/pedidos");
  revalidatePath("/contactos");
  revalidatePath("/inicio");
  revalidatePath("/");
  return { ok: true };
}

export async function updateOrderDetailsAction(input: {
  orderId: string;
  paymentMethod: PaymentMethodType;
  paymentStatus: PaymentStatusType;
  fulfillment: FulfillmentType;
  address?: string;
  deliveryZoneId?: string | null;
  notes?: string;
  locationId?: string;
}): Promise<ActionResult> {
  const user = await getCurrentUser();
  const supabase = await createClient();

  let deliveryFee = 0;
  if (input.fulfillment === "delivery" && input.deliveryZoneId) {
    const { data: z } = await supabase
      .from("delivery_zones")
      .select("fee")
      .eq("id", input.deliveryZoneId)
      .maybeSingle();
    deliveryFee = z?.fee ?? 0;
  }

  const updatePayload: Database["public"]["Tables"]["orders"]["Update"] = {
    payment_method: input.paymentMethod,
    payment_status: input.paymentStatus,
    fulfillment: input.fulfillment,
    address: input.fulfillment === "delivery" ? (input.address?.trim() || null) : null,
    delivery_zone_id:
      input.fulfillment === "delivery" ? (input.deliveryZoneId || null) : null,
    delivery_fee: deliveryFee,
    notes: input.notes?.trim() || null,
  };

  // Solo los dueños pueden reasignar un pedido de sede
  if (user.role === "admin" && input.locationId) {
    updatePayload.location_id = input.locationId;
  }

  const { error } = await supabase
    .from("orders")
    .update(updatePayload)
    .eq("id", input.orderId);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/pedidos");
  revalidatePath("/inicio");
  revalidatePath("/contactos");
  return { ok: true };
}

// ===========================================================================
// Ajustes (solo dueños - admin)
// ===========================================================================

export async function saveProductAction(input: {
  id?: string;
  categoryId: string;
  name: string;
  size?: string;
  description?: string;
  price: number;
  isAvailable: boolean;
}): Promise<ActionResult> {
  await requireAdmin();
  const name = input.name.trim();
  const price = Math.max(0, Math.round(Number(input.price) || 0));
  if (!name) return { ok: false, error: "El nombre del producto es obligatorio." };

  const supabase = await createClient();
  const payload = {
    category_id: input.categoryId,
    name,
    size: input.size?.trim() || null,
    description: input.description?.trim() || null,
    price,
    is_available: input.isAvailable,
  };

  const { error } = input.id
    ? await supabase.from("products").update(payload).eq("id", input.id)
    : await supabase.from("products").insert(payload);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/ajustes");
  revalidatePath("/pedidos");
  revalidatePath("/");
  return { ok: true };
}

export async function toggleProductAvailabilityAction(
  id: string,
  isAvailable: boolean,
): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase
    .from("products")
    .update({ is_available: isAvailable })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/ajustes");
  revalidatePath("/pedidos");
  revalidatePath("/");
  return { ok: true };
}

export async function deleteProductAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("products").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/ajustes");
  revalidatePath("/pedidos");
  return { ok: true };
}

export async function saveZoneAction(input: {
  id?: string;
  locationId: string;
  name: string;
  fee: number;
  isActive: boolean;
}): Promise<ActionResult> {
  await requireAdmin();
  const name = input.name.trim();
  const fee = Math.max(0, Math.round(Number(input.fee) || 0));
  if (!name) return { ok: false, error: "El nombre de la zona es obligatorio." };

  const supabase = await createClient();
  const payload = {
    location_id: input.locationId,
    name,
    fee,
    is_active: input.isActive,
  };

  const { error } = input.id
    ? await supabase.from("delivery_zones").update(payload).eq("id", input.id)
    : await supabase.from("delivery_zones").insert(payload);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/ajustes");
  revalidatePath("/pedidos");
  revalidatePath("/");
  return { ok: true };
}

export async function deleteZoneAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("delivery_zones").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/ajustes");
  revalidatePath("/pedidos");
  return { ok: true };
}

export async function updateChannelZernioAction(input: {
  channelId: string;
  phone: string;
  zernioAccountId: string;
}): Promise<ActionResult> {
  await requireAdmin();
  const zernioId = input.zernioAccountId.trim() || null;
  const supabase = await createClient();

  const { error } = await supabase
    .from("channels")
    .update({
      phone: normalizePhone(input.phone) || input.phone.trim(),
      zernio_account_id: zernioId,
      status: zernioId ? "connected" : "pending",
    })
    .eq("id", input.channelId);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/ajustes");
  revalidatePath("/");
  return { ok: true };
}

export async function createChannelAction(input: {
  locationId: string;
  displayName: string;
  phone: string;
}): Promise<ActionResult<{ id: string }>> {
  await requireAdmin();
  const displayName = input.displayName.trim();
  const phone = normalizePhone(input.phone) || input.phone.trim();
  if (!input.locationId || !displayName || !phone) {
    return { ok: false, error: "Completa sede, nombre y teléfono WhatsApp." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("channels")
    .insert({
      location_id: input.locationId,
      platform: "whatsapp",
      display_name: displayName,
      phone,
      status: "pending",
    })
    .select("id")
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: error?.message ?? "No se pudo agregar la línea de WhatsApp.",
    };
  }
  revalidatePath("/ajustes");
  revalidatePath("/");
  return { ok: true, data };
}

export async function disconnectChannelAction(
  channelId: string,
): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase
    .from("channels")
    .update({ zernio_account_id: null, status: "pending" })
    .eq("id", channelId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/ajustes");
  revalidatePath("/");
  return { ok: true };
}

export async function deleteChannelAction(
  channelId: string,
): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("channels").delete().eq("id", channelId);
  if (error) {
    return {
      ok: false,
      error:
        "No se puede eliminar esta línea porque ya tiene conversaciones asociadas.",
    };
  }
  revalidatePath("/ajustes");
  revalidatePath("/");
  return { ok: true };
}
