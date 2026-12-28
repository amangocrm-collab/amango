"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  moveOrderStageAction,
  updateOrderDetailsAction,
} from "@/app/crm-actions";
import {
  CheckIcon,
  CloseIcon,
  InboxIcon,
  OrdersIcon,
  PinIcon,
  PlusIcon,
} from "@/components/icons";
import {
  OrderCreatorModal,
  type CatalogProduct,
  type ContactOption,
  type ZoneOption,
} from "@/components/order-creator-modal";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Input,
  PageHeader,
  Select,
  Textarea,
} from "@/components/ui";
import type { Location } from "@/lib/auth";
import {
  formatCOP,
  formatDateTime,
  formatTimeAgo,
  FULFILLMENT_LABELS,
  PAYMENT_METHOD_LABELS,
  type PaymentMethod,
} from "@/lib/format";

export type PipelineStage = {
  id: string;
  slug: string;
  name: string;
  position: number;
  kind: "open" | "won" | "lost";
  color: string;
};

export type OrderItemRow = {
  id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  notes: string | null;
};

export type OrderCardRow = {
  id: string;
  code: string;
  location_id: string;
  location_name: string;
  stage_id: string;
  conversation_id: string | null;
  contact_id: string;
  contact_name: string;
  contact_phone: string;
  fulfillment: "delivery" | "pickup";
  address: string | null;
  delivery_zone_id: string | null;
  delivery_zone_name: string | null;
  delivery_fee: number;
  subtotal: number;
  total: number;
  payment_method: PaymentMethod;
  payment_status: "pending" | "paid";
  notes: string | null;
  created_at: string;
  items: OrderItemRow[];
};

export function OrdersPipeline({
  orders,
  stages,
  contacts,
  products,
  zones,
  locations,
  isAdmin,
  scopeLabel,
}: {
  orders: OrderCardRow[];
  stages: PipelineStage[];
  contacts: ContactOption[];
  products: CatalogProduct[];
  zones: ZoneOption[];
  locations: Location[];
  isAdmin: boolean;
  scopeLabel: string;
}) {
  const router = useRouter();
  const [stageFilter, setStageFilter] = useState<string>("open");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  // Campos editables del drawer
  const selected = useMemo(
    () => orders.find((o) => o.id === selectedId) ?? null,
    [orders, selectedId],
  );
  const [editPayMethod, setEditPayMethod] = useState<PaymentMethod>("nequi");
  const [editPayStatus, setEditPayStatus] = useState<"pending" | "paid">("pending");
  const [editFulfillment, setEditFulfillment] = useState<"delivery" | "pickup">("delivery");
  const [editAddress, setEditAddress] = useState("");
  const [editZoneId, setEditZoneId] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editLocationId, setEditLocationId] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const openStages = useMemo(
    () => stages.filter((s) => s.kind === "open"),
    [stages],
  );

  const nextStageMap = useMemo(() => {
    const m = new Map<string, PipelineStage>();
    const won = stages.find((s) => s.kind === "won");
    for (let i = 0; i < openStages.length; i++) {
      const next = openStages[i + 1] ?? won;
      if (next) m.set(openStages[i].id, next);
    }
    return m;
  }, [openStages, stages]);

  function openDetail(o: OrderCardRow) {
    setSelectedId(o.id);
    setEditPayMethod(o.payment_method);
    setEditPayStatus(o.payment_status);
    setEditFulfillment(o.fulfillment);
    setEditAddress(o.address ?? "");
    setEditZoneId(o.delivery_zone_id ?? "");
    setEditNotes(o.notes ?? "");
    setEditLocationId(o.location_id);
    setNotice(null);
  }

  function handleMove(orderId: string, stageId: string) {
    startTransition(async () => {
      await moveOrderStageAction(orderId, stageId);
      router.refresh();
    });
  }

  function handleSaveDetails(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    startTransition(async () => {
      const res = await updateOrderDetailsAction({
        orderId: selected.id,
        paymentMethod: editPayMethod,
        paymentStatus: editPayStatus,
        fulfillment: editFulfillment,
        address: editAddress,
        deliveryZoneId: editFulfillment === "delivery" ? editZoneId || null : null,
        notes: editNotes,
        ...(isAdmin ? { locationId: editLocationId } : {}),
      });
      setNotice(res.ok ? "Pedido actualizado." : res.error);
      router.refresh();
    });
  }

  const visibleOrdersMobile = useMemo(() => {
    if (stageFilter === "open") {
      const openIds = new Set(openStages.map((s) => s.id));
      return orders.filter((o) => openIds.has(o.stage_id));
    }
    if (stageFilter === "all") return orders;
    return orders.filter((o) => o.stage_id === stageFilter);
  }, [orders, stageFilter, openStages]);

  const activeCount = useMemo(() => {
    const openIds = new Set(openStages.map((s) => s.id));
    return orders.filter((o) => openIds.has(o.stage_id)).length;
  }, [orders, openStages]);

  const stageById = useMemo(
    () => new Map(stages.map((s) => [s.id, s])),
    [stages],
  );

  const editZones = useMemo(
    () =>
      zones.filter(
        (z) =>
          z.is_active &&
          z.location_id === (editLocationId || selected?.location_id),
      ),
    [zones, editLocationId, selected],
  );

  function renderOrderCard(o: OrderCardRow, showStagePill = false) {
    const st = stageById.get(o.stage_id);
    const next = nextStageMap.get(o.stage_id);
    return (
      <Card
        key={o.id}
        onClick={() => openDetail(o)}
        className="cursor-pointer p-3.5 transition hover:-translate-y-0.5 hover:border-mango/70"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-extrabold text-brand">{o.code}</span>
              {showStagePill && st && (
                <Badge
                  variant={
                    st.kind === "won"
                      ? "green"
                      : st.kind === "lost"
                        ? "danger"
                        : "mango"
                  }
                  className="text-[10px]"
                >
                  {st.name}
                </Badge>
              )}
              {isAdmin && (
                <span className="rounded-full bg-cream px-2 py-0.5 text-[10px] font-bold text-ink-2 border border-line">
                  {o.location_name.replace(/^Sede\s+/i, "")}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm font-extrabold text-ink">
              {o.contact_name}
            </p>
          </div>
          <span className="text-[11px] text-ink-3">
            {formatTimeAgo(o.created_at)}
          </span>
        </div>

        {/* Resumen de productos */}
        <ul className="mt-2 space-y-0.5 text-xs text-ink-2">
          {o.items.slice(0, 3).map((it) => (
            <li key={it.id} className="truncate">
              <span className="font-bold text-ink">{it.quantity}×</span>{" "}
              {it.product_name}
            </li>
          ))}
          {o.items.length > 3 && (
            <li className="text-[11px] text-ink-3">
              +{o.items.length - 3} producto(s) más
            </li>
          )}
        </ul>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
          <Badge variant="neutral" className="text-[10px]">
            {o.fulfillment === "delivery" ? "🛵 Domicilio" : "🏪 Recoge"}
          </Badge>
          <Badge
            variant={o.payment_status === "paid" ? "green" : "warning"}
            className="text-[10px]"
          >
            {PAYMENT_METHOD_LABELS[o.payment_method]} ·{" "}
            {o.payment_status === "paid" ? "Pagado" : "Pendiente"}
          </Badge>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5">
          <span className="text-sm font-extrabold text-brand">
            {formatCOP(o.total)}
          </span>
          {next && (
            <button
              type="button"
              disabled={isPending}
              onClick={(e) => {
                e.stopPropagation();
                handleMove(o.id, next.id);
              }}
              className="cursor-pointer rounded-full bg-soft-green px-2.5 py-1 text-[11px] font-extrabold text-brand transition hover:bg-mango hover:text-brand-deep"
            >
              → {next.name}
            </button>
          )}
        </div>
      </Card>
    );
  }

  return (
    <div>
      <PageHeader
        title="Pedidos"
        subtitle={`${activeCount} en curso · ${orders.length} registrados en total.`}
        badge={<Badge variant="green">{scopeLabel}</Badge>}
        action={
          <Button
            size="sm"
            variant="mango"
            onClick={() => setCreateOpen(true)}
            disabled={contacts.length === 0}
          >
            <PlusIcon className="h-4 w-4" />
            Nuevo pedido
          </Button>
        }
      />

      {/* Filtros en píldoras (siempre visible en móvil; en escritorio permite filtrar cerrados) */}
      <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setStageFilter("open")}
          className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-bold whitespace-nowrap transition ${
            stageFilter === "open"
              ? "bg-brand-mid text-white"
              : "bg-soft-green text-brand hover:bg-soft-green-hover"
          }`}
        >
          En curso ({activeCount})
        </button>
        {stages.map((s) => {
          const count = orders.filter((o) => o.stage_id === s.id).length;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStageFilter(s.id)}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-bold whitespace-nowrap transition ${
                stageFilter === s.id
                  ? "bg-brand-mid text-white"
                  : "bg-soft-green text-brand hover:bg-soft-green-hover"
              }`}
            >
              {s.name} ({count})
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setStageFilter("all")}
          className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-bold whitespace-nowrap transition ${
            stageFilter === "all"
              ? "bg-brand-mid text-white"
              : "bg-soft-green text-brand hover:bg-soft-green-hover"
          }`}
        >
          Todos ({orders.length})
        </button>
      </div>

      {orders.length === 0 ? (
        <EmptyState
          icon={<OrdersIcon className="h-6 w-6" />}
          title="Aún no hay pedidos"
          description="Crea el primer pedido aquí o directamente desde una conversación en la Bandeja."
          action={
            contacts.length > 0 ? (
              <Button onClick={() => setCreateOpen(true)}>
                <PlusIcon className="h-4 w-4" />
                Crear pedido
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* VISTA MÓVIL (o filtrada a una sola etapa en escritorio) */}
          <div
            className={
              stageFilter === "open"
                ? "grid gap-3 md:hidden"
                : "grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
            }
          >
            {visibleOrdersMobile.map((o) => renderOrderCard(o, true))}
            {visibleOrdersMobile.length === 0 && (
              <p className="col-span-full py-10 text-center text-sm text-ink-3">
                No hay pedidos en esta etapa.
              </p>
            )}
          </div>

          {/* VISTA KANBAN EN ESCRITORIO cuando se ven pedidos "En curso" */}
          {stageFilter === "open" && (
            <div className="hidden gap-3.5 overflow-x-auto pb-4 md:grid md:grid-cols-5">
              {openStages.map((stage) => {
                const colOrders = orders.filter((o) => o.stage_id === stage.id);
                const colSum = colOrders.reduce((s, o) => s + o.total, 0);
                return (
                  <div
                    key={stage.id}
                    className="flex min-h-[26rem] flex-col rounded-[20px] border border-line bg-surface/70 p-3"
                  >
                    <div className="mb-3 flex items-center justify-between gap-2 px-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: stage.color }}
                        />
                        <h2 className="text-xs font-extrabold text-ink">
                          {stage.name}
                        </h2>
                      </div>
                      <span className="rounded-full bg-soft-green px-2 py-0.5 text-[11px] font-extrabold text-brand">
                        {colOrders.length}
                      </span>
                    </div>

                    {colSum > 0 && (
                      <p className="mb-2.5 px-1 text-[11px] font-bold text-ink-3">
                        {formatCOP(colSum)}
                      </p>
                    )}

                    <div className="flex-1 space-y-2.5">
                      {colOrders.map((o) => renderOrderCard(o, false))}
                      {colOrders.length === 0 && (
                        <div className="rounded-2xl border border-dashed border-line p-4 text-center text-[11px] text-ink-3">
                          Sin pedidos
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Drawer de detalle y edición del pedido */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-brand-deep/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex h-full w-full max-w-md flex-col overflow-y-auto bg-surface p-5 shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-extrabold text-brand">
                    {selected.code}
                  </span>
                  <Badge variant="neutral" className="text-[11px]">
                    {selected.location_name}
                  </Badge>
                </div>
                <p className="mt-0.5 text-sm font-bold text-ink">
                  {selected.contact_name} · {selected.contact_phone}
                </p>
                <p className="text-[11px] text-ink-3">
                  Creado {formatDateTime(selected.created_at)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-soft-green text-brand"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            {selected.conversation_id && (
              <Link
                href={`/?chat=${selected.conversation_id}`}
                className="mb-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-soft-green px-3 py-2 text-xs font-bold text-brand hover:bg-soft-green-hover"
              >
                <InboxIcon className="h-3.5 w-3.5" />
                Ir al chat de WhatsApp
              </Link>
            )}

            {/* Mover etapa rápido */}
            <div className="mb-4">
              <FieldLabel>Etapa actual</FieldLabel>
              <div className="flex flex-wrap gap-1.5">
                {stages.map((s) => {
                  const active = selected.stage_id === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      disabled={isPending}
                      onClick={() => handleMove(selected.id, s.id)}
                      className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                        active
                          ? s.kind === "lost"
                            ? "bg-danger text-white"
                            : "bg-brand-mid text-white shadow-xs"
                          : "bg-soft-green text-brand hover:bg-soft-green-hover"
                      }`}
                    >
                      {active && <CheckIcon className="mr-1 inline h-3 w-3" />}
                      {s.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Detalle de productos */}
            <div className="mb-4 rounded-2xl bg-cream p-3.5">
              <p className="mb-2 text-[11px] font-extrabold tracking-wider text-ink-2 uppercase">
                Productos
              </p>
              <div className="space-y-1.5 text-xs">
                {selected.items.map((it) => (
                  <div key={it.id} className="flex justify-between gap-2">
                    <span className="text-ink">
                      <strong>{it.quantity}×</strong> {it.product_name}
                    </span>
                    <span className="font-bold text-ink">
                      {formatCOP(it.quantity * it.unit_price)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-2.5 space-y-1 border-t border-line pt-2 text-xs">
                <div className="flex justify-between text-ink-2">
                  <span>Subtotal</span>
                  <span>{formatCOP(selected.subtotal)}</span>
                </div>
                <div className="flex justify-between text-ink-2">
                  <span>
                    {FULFILLMENT_LABELS[selected.fulfillment]}
                    {selected.delivery_zone_name
                      ? ` (${selected.delivery_zone_name})`
                      : ""}
                  </span>
                  <span>{formatCOP(selected.delivery_fee)}</span>
                </div>
                <div className="flex justify-between pt-1 text-sm font-extrabold text-brand">
                  <span>Total</span>
                  <span>{formatCOP(selected.total)}</span>
                </div>
              </div>
            </div>

            {notice && (
              <p className="mb-3 rounded-xl bg-soft-yellow px-3 py-2 text-xs font-bold text-brand-deep">
                {notice}
              </p>
            )}

            {/* Editar pago, entrega o sede (solo dueños) */}
            <form onSubmit={handleSaveDetails} className="space-y-3">
              {isAdmin && locations.length > 1 && (
                <div>
                  <FieldLabel>Sede asignada</FieldLabel>
                  <Select
                    value={editLocationId}
                    onChange={(e) => {
                      setEditLocationId(e.target.value);
                      setEditZoneId("");
                    }}
                  >
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <FieldLabel>Medio de pago</FieldLabel>
                  <Select
                    value={editPayMethod}
                    onChange={(e) =>
                      setEditPayMethod(e.target.value as PaymentMethod)
                    }
                  >
                    {Object.entries(PAYMENT_METHOD_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <FieldLabel>Pago</FieldLabel>
                  <Select
                    value={editPayStatus}
                    onChange={(e) =>
                      setEditPayStatus(e.target.value as "pending" | "paid")
                    }
                  >
                    <option value="pending">Pendiente</option>
                    <option value="paid">Pagado</option>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <FieldLabel>Entrega</FieldLabel>
                  <Select
                    value={editFulfillment}
                    onChange={(e) =>
                      setEditFulfillment(e.target.value as "delivery" | "pickup")
                    }
                  >
                    <option value="delivery">Domicilio</option>
                    <option value="pickup">Recoge en sede</option>
                  </Select>
                </div>
                {editFulfillment === "delivery" && (
                  <div>
                    <FieldLabel>Zona</FieldLabel>
                    <Select
                      value={editZoneId}
                      onChange={(e) => setEditZoneId(e.target.value)}
                    >
                      <option value="">Sin zona ($0)</option>
                      {editZones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.name} ({formatCOP(z.fee)})
                        </option>
                      ))}
                    </Select>
                  </div>
                )}
              </div>

              {editFulfillment === "delivery" && (
                <div>
                  <FieldLabel>Dirección</FieldLabel>
                  <div className="relative">
                    <PinIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-3" />
                    <Input
                      value={editAddress}
                      onChange={(e) => setEditAddress(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>
              )}

              <div>
                <FieldLabel>Notas</FieldLabel>
                <Textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                />
              </div>

              <Button type="submit" disabled={isPending} className="w-full">
                Guardar cambios
              </Button>
            </form>
          </div>
        </div>
      )}

      <OrderCreatorModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        contacts={contacts}
        products={products}
        zones={zones}
        onCreated={() => router.refresh()}
      />
    </div>
  );
}
