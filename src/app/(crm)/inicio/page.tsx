import type { Metadata } from "next";
import Link from "next/link";
import { InboxIcon, PinIcon } from "@/components/icons";
import { Badge, Card, PageHeader } from "@/components/ui";
import {
  getActiveLocation,
  getCurrentUser,
  getVisibleLocations,
} from "@/lib/auth";
import {
  formatCOP,
  formatDuration,
  formatTimeAgo,
  PAYMENT_METHOD_LABELS,
  type PaymentMethod,
} from "@/lib/format";
import { flushPendingMetaPurchases } from "@/lib/meta-capi";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Inicio",
};

type RangeKey = "hoy" | "7d" | "30d" | "todo";

function rangeStartIso(range: RangeKey): string | null {
  const now = new Date();
  if (range === "hoy") {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return start.toISOString();
  }
  if (range === "7d") return new Date(now.getTime() - 7 * 86_400_000).toISOString();
  if (range === "30d") return new Date(now.getTime() - 30 * 86_400_000).toISOString();
  return null;
}

export default async function InicioPage({
  searchParams,
}: {
  searchParams: Promise<{ rango?: string }>;
}) {
  void flushPendingMetaPurchases();
  const [{ rango }, user, activeLocation, locations, supabase] =
    await Promise.all([
      searchParams,
      getCurrentUser(),
      getActiveLocation(),
      getVisibleLocations(),
      createClient(),
    ]);

  const activeRange: RangeKey =
    rango === "hoy" || rango === "7d" || rango === "30d" || rango === "todo"
      ? rango
      : "30d";
  const sinceIso = rangeStartIso(activeRange);

  let ordersQuery = supabase
    .from("orders")
    .select(
      "id, location_id, stage_id, total, payment_method, payment_status, created_at, pipeline_stages ( id, name, kind, color ), order_items ( product_name, quantity, unit_price )",
    );
  let convsQuery = supabase
    .from("conversations")
    .select(
      "id, location_id, status, sale_status, unread_count, last_message_at, last_message_preview, first_inbound_at, first_response_at, contacts ( full_name, phone ), locations ( name )",
    )
    .order("last_message_at", { ascending: false });

  if (activeLocation) {
    ordersQuery = ordersQuery.eq("location_id", activeLocation.id);
    convsQuery = convsQuery.eq("location_id", activeLocation.id);
  }
  if (sinceIso) {
    ordersQuery = ordersQuery.gte("created_at", sinceIso);
  }

  const [{ data: rawOrders }, { data: rawConvs }, { data: rawStages }] =
    await Promise.all([
      ordersQuery,
      convsQuery,
      supabase.from("pipeline_stages").select("*").order("position"),
    ]);

  const orders = rawOrders ?? [];
  const convs = rawConvs ?? [];
  const stages = rawStages ?? [];

  const wonOrders = orders.filter((o) => o.pipeline_stages?.kind === "won");
  const lostOrders = orders.filter((o) => o.pipeline_stages?.kind === "lost");
  const activeOrders = orders.filter((o) => o.pipeline_stages?.kind === "open");

  const deliveredSales = wonOrders.reduce((s, o) => s + o.total, 0);
  const avgTicket = wonOrders.length
    ? Math.round(deliveredSales / wonOrders.length)
    : 0;
  const closedTotal = wonOrders.length + lostOrders.length;
  const winRate = closedTotal
    ? Math.round((wonOrders.length / closedTotal) * 100)
    : null;

  const unreadConvs = convs.filter((c) => c.unread_count > 0);

  // Tiempo promedio de primera respuesta (en segundos)
  const responseSecs = convs
    .filter((c) => c.first_inbound_at && c.first_response_at)
    .map(
      (c) =>
        (new Date(c.first_response_at!).getTime() -
          new Date(c.first_inbound_at!).getTime()) /
        1000,
    )
    .filter((s) => s >= 0 && s < 86_400);
  const avgResponseSecs = responseSecs.length
    ? responseSecs.reduce((a, b) => a + b, 0) / responseSecs.length
    : null;

  // Productos más vendidos (unidades + ingresos en COP sobre pedidos entregados/vendidos)
  const productTotals = new Map<
    string,
    { name: string; quantity: number; revenue: number }
  >();
  for (const ord of wonOrders) {
    for (const it of ord.order_items ?? []) {
      const key = it.product_name.trim().toLowerCase();
      const prev = productTotals.get(key) ?? {
        name: it.product_name.trim(),
        quantity: 0,
        revenue: 0,
      };
      prev.quantity += it.quantity;
      prev.revenue += it.quantity * it.unit_price;
      productTotals.set(key, prev);
    }
  }
  const topProducts = Array.from(productTotals.values()).sort(
    (a, b) => b.quantity - a.quantity || b.revenue - a.revenue,
  );
  const totalUnitsSold = topProducts.reduce((s, p) => s + p.quantity, 0);

  // Distribución por método de pago (solo entregados + activos)
  const paymentBreakdown = (
    Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]
  ).map((method) => {
    const subset = orders.filter(
      (o) =>
        o.payment_method === method && o.pipeline_stages?.kind !== "lost",
    );
    return {
      method,
      label: PAYMENT_METHOD_LABELS[method],
      count: subset.length,
      sum: subset.reduce((s, o) => s + o.total, 0),
    };
  });

  // Comparativo por sede (solo dueños cuando ven Todas)
  const showLocationCompare =
    user.role === "admin" && !activeLocation && locations.length > 1;
  const locationStats = showLocationCompare
    ? locations.map((loc) => {
        const locOrders = orders.filter((o) => o.location_id === loc.id);
        const locWon = locOrders.filter(
          (o) => o.pipeline_stages?.kind === "won",
        );
        const locUnread = convs.filter(
          (c) => c.location_id === loc.id && c.unread_count > 0,
        ).length;
        return {
          ...loc,
          totalOrders: locOrders.length,
          deliveredSales: locWon.reduce((s, o) => s + o.total, 0),
          activeOrders: locOrders.filter(
            (o) => o.pipeline_stages?.kind === "open",
          ).length,
          unread: locUnread,
        };
      })
    : [];

  const scopeLabel = activeLocation ? activeLocation.name : "Todas las sedes";

  return (
    <div>
      <PageHeader
        title="Resumen"
        subtitle={
          user.role === "admin"
            ? "Indicadores reales de ventas, pedidos y atención por sede."
            : "Resumen operativo de tu sede."
        }
        badge={<Badge variant="green">{scopeLabel}</Badge>}
        action={
          <div className="flex gap-1.5">
            {(
              [
                ["hoy", "Hoy"],
                ["7d", "7 días"],
                ["30d", "30 días"],
                ["todo", "Todo"],
              ] as const
            ).map(([key, label]) => (
              <Link
                key={key}
                href={`/inicio?rango=${key}`}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  activeRange === key
                    ? "bg-brand-mid text-white shadow-xs"
                    : "bg-soft-green text-brand hover:bg-soft-green-hover"
                }`}
              >
                {label}
              </Link>
            ))}
          </div>
        }
      />

      {/* KPIs principales */}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Card className="p-4">
          <p className="text-[11px] font-extrabold tracking-wider text-ink-3 uppercase">
            Ventas entregadas
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-brand">
            {formatCOP(deliveredSales)}
          </p>
          <p className="mt-0.5 text-xs text-ink-3">
            {wonOrders.length} pedido(s) entregado(s)
          </p>
        </Card>

        <Card className="p-4">
          <p className="text-[11px] font-extrabold tracking-wider text-ink-3 uppercase">
            Pedidos en curso
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-ink">
            {activeOrders.length}
          </p>
          <p className="mt-0.5 text-xs text-ink-3">
            {orders.length} totales en el período
          </p>
        </Card>

        <Card className="p-4">
          <p className="text-[11px] font-extrabold tracking-wider text-ink-3 uppercase">
            Ticket promedio
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-ink">
            {formatCOP(avgTicket)}
          </p>
          <p className="mt-0.5 text-xs text-ink-3">Sobre pedidos entregados</p>
        </Card>

        <Card className="p-4">
          <p className="text-[11px] font-extrabold tracking-wider text-ink-3 uppercase">
            Entregados vs. cancelados
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-brand">
            {winRate !== null ? `${winRate}%` : "—"}
          </p>
          <p className="mt-0.5 text-xs text-ink-3">
            {wonOrders.length} entregados · {lostOrders.length} cancelados
          </p>
        </Card>

        <Card className="p-4">
          <p className="text-[11px] font-extrabold tracking-wider text-ink-3 uppercase">
            Chats sin responder
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-ink">
            {unreadConvs.length}
          </p>
          <Link
            href="/"
            className="mt-0.5 inline-block text-xs font-bold text-brand hover:underline"
          >
            Ir a la bandeja →
          </Link>
        </Card>

        <Card className="p-4">
          <p className="text-[11px] font-extrabold tracking-wider text-ink-3 uppercase">
            Primera respuesta
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-ink">
            {formatDuration(avgResponseSecs)}
          </p>
          <p className="mt-0.5 text-xs text-ink-3">Promedio en WhatsApp</p>
        </Card>
      </div>

      {/* Comparativo por sede (solo dueños viendo Todas) */}
      {showLocationCompare && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2">
          {locationStats.map((loc) => (
            <Card key={loc.id} className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-soft-green text-brand">
                    <PinIcon className="h-4 w-4" />
                  </span>
                  <h2 className="text-sm font-extrabold text-ink">{loc.name}</h2>
                </div>
                {loc.unread > 0 && (
                  <Badge variant="mango">{loc.unread} sin leer</Badge>
                )}
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 rounded-2xl bg-cream p-3 text-center">
                <div>
                  <p className="text-[10px] font-bold text-ink-3 uppercase">
                    Ventas
                  </p>
                  <p className="text-sm font-extrabold text-brand">
                    {formatCOP(loc.deliveredSales)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-ink-3 uppercase">
                    En curso
                  </p>
                  <p className="text-sm font-extrabold text-ink">
                    {loc.activeOrders}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-ink-3 uppercase">
                    Total
                  </p>
                  <p className="text-sm font-extrabold text-ink">
                    {loc.totalOrders}
                  </p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Pedidos por etapa */}
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-ink">
              Pedidos por etapa
            </h2>
            <Link
              href="/pedidos"
              className="text-xs font-bold text-brand hover:underline"
            >
              Abrir pipeline
            </Link>
          </div>
          <div className="space-y-2.5">
            {stages.map((st) => {
              const cnt = orders.filter((o) => o.stage_id === st.id).length;
              const pct = orders.length
                ? Math.round((cnt / orders.length) * 100)
                : 0;
              return (
                <div key={st.id}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-bold text-ink">{st.name}</span>
                    <span className="font-extrabold text-ink-2">
                      {cnt} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-cream">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(pct, cnt > 0 ? 6 : 0)}%`,
                        backgroundColor: st.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Medios de pago */}
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-extrabold text-ink">
            Medios de pago registrados
          </h2>
          <div className="space-y-2">
            {paymentBreakdown.map((row) => (
              <div
                key={row.method}
                className="flex items-center justify-between rounded-xl bg-cream px-3.5 py-2.5 text-xs"
              >
                <span className="font-bold text-ink">{row.label}</span>
                <div className="flex items-center gap-3">
                  <span className="text-ink-3">{row.count} ped.</span>
                  <span className="font-extrabold text-brand">
                    {formatCOP(row.sum)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Productos vendidos */}
      <Card className="mt-5 p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-extrabold text-ink">
              Productos vendidos
            </h2>
            <p className="text-xs text-ink-3">
              Conteo automático desde ventas marcadas en WhatsApp y pedidos entregados.
            </p>
          </div>
          <Badge variant="green">{totalUnitsSold} und.</Badge>
        </div>
        {topProducts.length === 0 ? (
          <p className="text-xs text-ink-3">
            Aún no hay productos vendidos en este período.
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {topProducts.slice(0, 12).map((prod) => (
              <div
                key={prod.name}
                className="flex items-center justify-between gap-2 rounded-xl bg-cream px-3.5 py-2.5 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-mango px-1.5 text-[11px] font-extrabold text-brand-deep">
                    {prod.quantity}×
                  </span>
                  <span className="truncate font-bold text-ink">
                    {prod.name}
                  </span>
                </div>
                <span className="shrink-0 font-extrabold text-brand">
                  {formatCOP(prod.revenue)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Chats esperando respuesta */}
      <Card className="mt-5 p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-ink">
            Conversaciones esperando respuesta
          </h2>
          <Badge variant={unreadConvs.length > 0 ? "mango" : "green"}>
            {unreadConvs.length}
          </Badge>
        </div>
        {unreadConvs.length === 0 ? (
          <p className="text-xs text-ink-3">
            ¡Al día! No hay mensajes sin leer en esta vista.
          </p>
        ) : (
          <div className="space-y-2">
            {unreadConvs.slice(0, 6).map((c) => (
              <Link
                key={c.id}
                href={`/?chat=${c.id}`}
                className="flex items-center justify-between gap-3 rounded-2xl bg-cream px-3.5 py-3 transition hover:bg-soft-green/60"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-mango text-xs font-extrabold text-brand-deep">
                    <InboxIcon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink">
                      {c.contacts?.full_name ?? "Cliente"}
                      {user.role === "admin" && c.locations?.name ? (
                        <span className="ml-2 text-xs font-normal text-ink-3">
                          · {c.locations.name}
                        </span>
                      ) : null}
                    </p>
                    <p className="truncate text-xs text-ink-2">
                      {c.last_message_preview}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-mango px-1.5 text-[11px] font-extrabold text-brand-deep">
                    {c.unread_count}
                  </span>
                  <p className="mt-0.5 text-[10px] text-ink-3">
                    {formatTimeAgo(c.last_message_at)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
