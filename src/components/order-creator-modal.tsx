"use client";

import { useMemo, useState, useTransition } from "react";
import { createOrderAction } from "@/app/crm-actions";
import { CloseIcon, PlusIcon, TrashIcon } from "@/components/icons";
import {
  Badge,
  Button,
  FieldLabel,
  Input,
  Select,
  Textarea,
} from "@/components/ui";
import {
  formatCOP,
  PAYMENT_METHOD_LABELS,
  type PaymentMethod,
} from "@/lib/format";

export type CatalogProduct = {
  id: string;
  name: string;
  size: string | null;
  price: number;
  is_available: boolean;
  category_name: string;
  category_emoji: string;
};

export type ZoneOption = {
  id: string;
  location_id: string;
  name: string;
  fee: number;
  is_active: boolean;
};

export type ContactOption = {
  id: string;
  location_id: string;
  full_name: string;
  phone: string;
  default_address: string | null;
  default_zone_id: string | null;
};

type CartItem = {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  notes: string;
};

export function OrderCreatorModal({
  open,
  onClose,
  contacts,
  products,
  zones,
  presetContact,
  conversationId,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  contacts: ContactOption[];
  products: CatalogProduct[];
  zones: ZoneOption[];
  presetContact?: ContactOption | null;
  conversationId?: string | null;
  onCreated?: (order: { id: string; code: string }) => void;
}) {
  const initialContact = presetContact ?? contacts[0] ?? null;
  const [contactId, setContactId] = useState(initialContact?.id ?? "");
  const [fulfillment, setFulfillment] = useState<"delivery" | "pickup">("delivery");
  const [address, setAddress] = useState(initialContact?.default_address ?? "");
  const [zoneId, setZoneId] = useState(initialContact?.default_zone_id ?? "");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("nequi");
  const [paymentStatus, setPaymentStatus] = useState<"pending" | "paid">("pending");
  const [notes, setNotes] = useState("");
  const [searchProd, setSearchProd] = useState("");
  const [items, setItems] = useState<CartItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const selectedContact = useMemo(
    () =>
      presetContact ??
      contacts.find((c) => c.id === contactId) ??
      contacts[0] ??
      null,
    [presetContact, contacts, contactId],
  );

  const locationId = selectedContact?.location_id ?? "";

  const availableZones = useMemo(
    () => zones.filter((z) => z.is_active && z.location_id === locationId),
    [zones, locationId],
  );

  const filteredProducts = useMemo(() => {
    const q = searchProd.trim().toLowerCase();
    return products.filter(
      (p) =>
        p.is_available &&
        (!q ||
          p.name.toLowerCase().includes(q) ||
          p.category_name.toLowerCase().includes(q)),
    );
  }, [products, searchProd]);

  const subtotal = items.reduce((s, it) => s + it.price * it.quantity, 0);
  const activeZone = availableZones.find((z) => z.id === zoneId);
  const deliveryFee = fulfillment === "delivery" ? (activeZone?.fee ?? 0) : 0;
  const total = subtotal + deliveryFee;

  if (!open) return null;

  function handleContactChange(newId: string) {
    setContactId(newId);
    const c = contacts.find((x) => x.id === newId);
    if (c) {
      setAddress(c.default_address ?? "");
      setZoneId(c.default_zone_id ?? "");
    }
  }

  function addProduct(p: CatalogProduct) {
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.productId === p.id);
      if (idx >= 0) {
        return prev.map((i, k) =>
          k === idx ? { ...i, quantity: i.quantity + 1 } : i,
        );
      }
      return [
        ...prev,
        { productId: p.id, name: p.name, price: p.price, quantity: 1, notes: "" },
      ];
    });
  }

  function updateQty(productId: string, delta: number) {
    setItems((prev) =>
      prev
        .map((i) =>
          i.productId === productId
            ? { ...i, quantity: i.quantity + delta }
            : i,
        )
        .filter((i) => i.quantity > 0),
    );
  }

  function handleSubmit() {
    if (!selectedContact) {
      setError("Selecciona un cliente.");
      return;
    }
    if (!items.length) {
      setError("Agrega al menos un producto.");
      return;
    }
    setError(null);

    startTransition(async () => {
      const res = await createOrderAction({
        contactId: selectedContact.id,
        conversationId: conversationId ?? null,
        locationId: selectedContact.location_id,
        fulfillment,
        address,
        deliveryZoneId: fulfillment === "delivery" ? zoneId || null : null,
        paymentMethod,
        paymentStatus,
        notes,
        items: items.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          notes: i.notes,
        })),
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      setItems([]);
      setNotes("");
      if (res.data) onCreated?.(res.data);
      onClose();
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-brand-deep/45 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Nuevo pedido"
    >
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[24px] bg-surface shadow-2xl sm:rounded-[24px]">
        {/* Cabecera */}
        <div className="flex items-center justify-between border-b border-line bg-cream px-5 py-4">
          <div>
            <h2 className="text-lg font-extrabold text-ink">Nuevo pedido</h2>
            <p className="text-xs text-ink-3">
              Arma el carrito y calcula el domicilio por zona automáticamente.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-surface text-ink-2 border border-line hover:bg-soft-green"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Contenido con scroll */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Cliente */}
          {presetContact ? (
            <div className="flex items-center justify-between rounded-2xl bg-soft-green/70 px-4 py-3">
              <div>
                <p className="text-xs font-extrabold tracking-wider text-brand uppercase">
                  Cliente
                </p>
                <p className="text-sm font-bold text-ink">
                  {presetContact.full_name} · {presetContact.phone}
                </p>
              </div>
              <Badge variant="whatsapp">Desde chat</Badge>
            </div>
          ) : (
            <div>
              <FieldLabel htmlFor="ord-contact">Cliente</FieldLabel>
              <Select
                id="ord-contact"
                value={selectedContact?.id ?? ""}
                onChange={(e) => handleContactChange(e.target.value)}
              >
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name} ({c.phone})
                  </option>
                ))}
              </Select>
            </div>
          )}

          {/* Selector de productos */}
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <FieldLabel htmlFor="ord-prod-search">Menú Amango</FieldLabel>
              <span className="text-xs font-semibold text-ink-3">
                Toca + para sumar
              </span>
            </div>
            <Input
              id="ord-prod-search"
              placeholder="Buscar mangolada, chamoyada, waffle, combo..."
              value={searchProd}
              onChange={(e) => setSearchProd(e.target.value)}
              className="mb-2.5"
            />
            <div className="grid max-h-48 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {filteredProducts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addProduct(p)}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-line bg-cream/70 px-3 py-2 text-left transition hover:border-mango hover:bg-soft-yellow/60"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-ink">
                      {p.category_emoji} {p.name}
                    </p>
                    <p className="text-[11px] font-extrabold text-brand">
                      {formatCOP(p.price)}
                      {p.size ? ` · ${p.size}` : ""}
                    </p>
                  </div>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-mango text-brand-deep shadow-xs">
                    <PlusIcon className="h-4 w-4" />
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Carrito */}
          {items.length > 0 && (
            <div className="rounded-2xl border border-line bg-cream/60 p-3.5">
              <p className="mb-2 text-xs font-extrabold tracking-wider text-ink-2 uppercase">
                Productos del pedido
              </p>
              <div className="space-y-2">
                {items.map((it) => (
                  <div
                    key={it.productId}
                    className="flex items-center justify-between gap-2 rounded-xl bg-surface px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-ink">
                        {it.name}
                      </p>
                      <p className="text-[11px] text-ink-3">
                        {formatCOP(it.price)} c/u
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateQty(it.productId, -1)}
                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg bg-soft-green text-sm font-extrabold text-brand"
                      >
                        −
                      </button>
                      <span className="w-5 text-center text-xs font-extrabold">
                        {it.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQty(it.productId, 1)}
                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg bg-mango text-sm font-extrabold text-brand-deep"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => updateQty(it.productId, -it.quantity)}
                        aria-label="Quitar"
                        className="ml-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-ink-3 hover:bg-danger-soft hover:text-danger"
                      >
                        <TrashIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Entrega y zona */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel>Entrega</FieldLabel>
              <div className="grid grid-cols-2 gap-2">
                {(["delivery", "pickup"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setFulfillment(mode)}
                    className={`cursor-pointer rounded-xl px-3 py-2 text-xs font-bold transition ${
                      fulfillment === mode
                        ? "bg-brand-mid text-white shadow-xs"
                        : "bg-soft-green text-brand"
                    }`}
                  >
                    {mode === "delivery" ? "🛵 Domicilio" : "🏪 Recoge"}
                  </button>
                ))}
              </div>
            </div>

            {fulfillment === "delivery" && (
              <div>
                <FieldLabel htmlFor="ord-zone">Zona de domicilio</FieldLabel>
                <Select
                  id="ord-zone"
                  value={zoneId}
                  onChange={(e) => setZoneId(e.target.value)}
                >
                  <option value="">Sin zona ($0)</option>
                  {availableZones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name} · {formatCOP(z.fee)}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>

          {fulfillment === "delivery" && (
            <div>
              <FieldLabel htmlFor="ord-address">Dirección de entrega</FieldLabel>
              <Input
                id="ord-address"
                placeholder="Ej. Cra 51B #84-90, Torre 2 Apto 401"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>
          )}

          {/* Pago */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="ord-pay">Medio de pago</FieldLabel>
              <Select
                id="ord-pay"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              >
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <FieldLabel htmlFor="ord-pay-status">Estado del pago</FieldLabel>
              <Select
                id="ord-pay-status"
                value={paymentStatus}
                onChange={(e) =>
                  setPaymentStatus(e.target.value as "pending" | "paid")
                }
              >
                <option value="pending">Pendiente de pago</option>
                <option value="paid">Pagado</option>
              </Select>
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="ord-notes">Notas del pedido</FieldLabel>
            <Textarea
              id="ord-notes"
              rows={2}
              placeholder="Ej. Extra limón, sin pimienta, dejar en portería..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {error && (
            <p className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-xs font-bold text-danger">
              {error}
            </p>
          )}
        </div>

        {/* Pie con resumen y botón */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-cream px-5 py-4">
          <div className="text-xs text-ink-2">
            <span>Subtotal {formatCOP(subtotal)}</span>
            {fulfillment === "delivery" && (
              <span> · Domicilio {formatCOP(deliveryFee)}</span>
            )}
            <p className="text-base font-extrabold text-brand">
              Total {formatCOP(total)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" type="button" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={isPending || items.length === 0}
              onClick={handleSubmit}
            >
              {isPending ? "Guardando..." : "Crear pedido"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
