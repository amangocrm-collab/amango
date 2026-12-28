"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  deleteProductAction,
  deleteZoneAction,
  saveProductAction,
  saveZoneAction,
  toggleProductAvailabilityAction,
  updateChannelZernioAction,
} from "@/app/crm-actions";
import {
  LockIcon,
  PinIcon,
  PlusIcon,
  RefreshIcon,
  TrashIcon,
} from "@/components/icons";
import {
  Badge,
  Button,
  Card,
  FieldLabel,
  Input,
  PageHeader,
  Select,
} from "@/components/ui";
import { formatCOP, formatDateTime } from "@/lib/format";

type Tab = "general" | "menu" | "zonas" | "whatsapp";

export type SettingsLocation = {
  id: string;
  slug: string;
  name: string;
  address: string | null;
  phone: string | null;
};

export type SettingsProfile = {
  id: string;
  full_name: string;
  email: string | null;
  role: "admin" | "location_staff";
  is_active: boolean;
  location_name: string | null;
};

export type SettingsCategory = {
  id: string;
  name: string;
  emoji: string;
};

export type SettingsProduct = {
  id: string;
  category_id: string;
  category_name: string;
  category_emoji: string;
  name: string;
  size: string | null;
  description: string | null;
  price: number;
  is_available: boolean;
};

export type SettingsZone = {
  id: string;
  location_id: string;
  location_name: string;
  name: string;
  fee: number;
  is_active: boolean;
};

export type SettingsChannel = {
  id: string;
  location_id: string;
  location_name: string;
  display_name: string;
  phone: string;
  zernio_account_id: string | null;
  status: "pending" | "connected" | "disconnected";
};

export type SettingsWebhookEvent = {
  id: string;
  zernio_event_id: string;
  event_type: string;
  processed_at: string | null;
  error: string | null;
  created_at: string;
};

export function SettingsView({
  locations,
  profiles,
  categories,
  products,
  zones,
  channels,
  webhookEvents,
  zernioConfigured,
  webhookSecretConfigured,
}: {
  locations: SettingsLocation[];
  profiles: SettingsProfile[];
  categories: SettingsCategory[];
  products: SettingsProduct[];
  zones: SettingsZone[];
  channels: SettingsChannel[];
  webhookEvents: SettingsWebhookEvent[];
  zernioConfigured: boolean;
  webhookSecretConfigured: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("menu");
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Nuevo producto
  const [pCat, setPCat] = useState(categories[0]?.id ?? "");
  const [pName, setPName] = useState("");
  const [pSize, setPSize] = useState("");
  const [pPrice, setPPrice] = useState("");

  // Nueva zona
  const [zLoc, setZLoc] = useState(locations[0]?.id ?? "");
  const [zName, setZName] = useState("");
  const [zFee, setZFee] = useState("");

  // Canales Zernio
  const [channelDrafts, setChannelDrafts] = useState<
    Record<string, { phone: string; zernioAccountId: string }>
  >(() =>
    Object.fromEntries(
      channels.map((ch) => [
        ch.id,
        { phone: ch.phone, zernioAccountId: ch.zernio_account_id ?? "" },
      ]),
    ),
  );
  const [remoteChannels, setRemoteChannels] = useState<
    Array<{ id: string; label: string; phone: string | null; status: string }>
  >([]);
  const [syncLoading, setSyncLoading] = useState(false);

  const webhookUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/webhooks/zernio`
      : "/api/webhooks/zernio";

  function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveProductAction({
        categoryId: pCat || categories[0]?.id || "",
        name: pName,
        size: pSize,
        price: Number(pPrice) || 0,
        isAvailable: true,
      });
      if (res.ok) {
        setPName("");
        setPSize("");
        setPPrice("");
        setNotice("Producto agregado al menú.");
        router.refresh();
      } else {
        setNotice(res.error);
      }
    });
  }

  function handleAddZone(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveZoneAction({
        locationId: zLoc || locations[0]?.id || "",
        name: zName,
        fee: Number(zFee) || 0,
        isActive: true,
      });
      if (res.ok) {
        setZName("");
        setZFee("");
        setNotice("Zona de domicilio guardada.");
        router.refresh();
      } else {
        setNotice(res.error);
      }
    });
  }

  function handleSaveChannel(channelId: string) {
    const draft = channelDrafts[channelId];
    if (!draft) return;
    startTransition(async () => {
      const res = await updateChannelZernioAction({
        channelId,
        phone: draft.phone,
        zernioAccountId: draft.zernioAccountId,
      });
      setNotice(
        res.ok ? "Canal WhatsApp actualizado." : res.error,
      );
      router.refresh();
    });
  }

  async function detectZernioChannels() {
    setSyncLoading(true);
    setNotice(null);
    try {
      const res = await fetch("/api/zernio/channels");
      const data = (await res.json()) as {
        channels?: Array<{
          id: string;
          label: string;
          phone: string | null;
          status: string;
        }>;
        error?: string;
      };
      if (!res.ok) {
        setNotice(data.error ?? "No se pudo consultar Zernio.");
      } else {
        setRemoteChannels(data.channels ?? []);
        setNotice(
          data.channels?.length
            ? `Se encontraron ${data.channels.length} cuenta(s) WhatsApp en Zernio.`
            : "Zernio respondió OK, pero aún no tienes números de WhatsApp conectados en tu cuenta.",
        );
      }
    } catch {
      setNotice("Error de red consultando Zernio.");
    } finally {
      setSyncLoading(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Ajustes"
        subtitle="Gestión de menú, tarifas de domicilio por zona, WhatsApp (Zernio) y sedes."
        badge={
          <Badge variant="mango">
            <LockIcon className="h-3 w-3" />
            Solo dueños
          </Badge>
        }
      />

      {/* Pestañas */}
      <div className="mb-5 flex gap-1.5 overflow-x-auto pb-1">
        {(
          [
            ["menu", `Menú (${products.length})`],
            ["zonas", `Zonas domicilio (${zones.length})`],
            ["whatsapp", "WhatsApp · Zernio"],
            ["general", "Sedes y equipo"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setTab(key);
              setNotice(null);
            }}
            className={`cursor-pointer rounded-full px-3.5 py-2 text-xs font-bold whitespace-nowrap transition ${
              tab === key
                ? "bg-brand-mid text-white shadow-xs"
                : "bg-soft-green text-brand hover:bg-soft-green-hover"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="mb-4 rounded-2xl bg-soft-yellow px-4 py-2.5 text-xs font-bold text-brand-deep">
          {notice}
        </div>
      )}

      {/* TAB: MENÚ */}
      {tab === "menu" && (
        <div className="space-y-5">
          <Card className="p-5">
            <h2 className="mb-3 text-sm font-extrabold text-ink">
              Agregar producto al catálogo
            </h2>
            <form
              onSubmit={handleAddProduct}
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
            >
              <div>
                <FieldLabel>Categoría</FieldLabel>
                <Select value={pCat} onChange={(e) => setPCat(e.target.value)}>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.emoji} {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="lg:col-span-2">
                <FieldLabel>Nombre</FieldLabel>
                <Input
                  required
                  placeholder="Ej. Mangolada Especial"
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel>Tamaño</FieldLabel>
                <Input
                  placeholder="12 oz"
                  value={pSize}
                  onChange={(e) => setPSize(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel>Precio (COP)</FieldLabel>
                <div className="flex gap-2">
                  <Input
                    required
                    type="number"
                    min={0}
                    step={500}
                    placeholder="18000"
                    value={pPrice}
                    onChange={(e) => setPPrice(e.target.value)}
                  />
                  <Button type="submit" disabled={isPending} className="shrink-0">
                    <PlusIcon className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </form>
          </Card>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {products.map((p) => (
              <Card
                key={p.id}
                className="flex items-center justify-between gap-3 p-3.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink">
                    {p.category_emoji} {p.name}
                  </p>
                  <p className="text-xs text-ink-3">
                    {p.category_name}
                    {p.size ? ` · ${p.size}` : ""} ·{" "}
                    <strong className="text-brand">{formatCOP(p.price)}</strong>
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() =>
                      startTransition(async () => {
                        await toggleProductAvailabilityAction(
                          p.id,
                          !p.is_available,
                        );
                        router.refresh();
                      })
                    }
                    className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                      p.is_available
                        ? "bg-soft-green text-brand"
                        : "bg-danger-soft text-danger"
                    }`}
                  >
                    {p.is_available ? "Disponible" : "Agotado"}
                  </button>
                  <button
                    type="button"
                    aria-label="Eliminar producto"
                    disabled={isPending}
                    onClick={() =>
                      startTransition(async () => {
                        await deleteProductAction(p.id);
                        router.refresh();
                      })
                    }
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-ink-3 hover:bg-danger-soft hover:text-danger"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* TAB: ZONAS DE DOMICILIO */}
      {tab === "zonas" && (
        <div className="space-y-5">
          <Card className="p-5">
            <h2 className="mb-3 text-sm font-extrabold text-ink">
              Nueva zona de domicilio
            </h2>
            <form
              onSubmit={handleAddZone}
              className="grid gap-3 sm:grid-cols-4"
            >
              <div>
                <FieldLabel>Sede</FieldLabel>
                <Select value={zLoc} onChange={(e) => setZLoc(e.target.value)}>
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="sm:col-span-2">
                <FieldLabel>Barrio / Zona</FieldLabel>
                <Input
                  required
                  placeholder="Ej. Altos del Prado"
                  value={zName}
                  onChange={(e) => setZName(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel>Tarifa (COP)</FieldLabel>
                <div className="flex gap-2">
                  <Input
                    required
                    type="number"
                    min={0}
                    step={500}
                    placeholder="6000"
                    value={zFee}
                    onChange={(e) => setZFee(e.target.value)}
                  />
                  <Button type="submit" disabled={isPending} className="shrink-0">
                    <PlusIcon className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </form>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            {locations.map((loc) => {
              const locZones = zones.filter((z) => z.location_id === loc.id);
              return (
                <Card key={loc.id} className="p-5">
                  <h3 className="mb-3 text-sm font-extrabold text-ink">
                    {loc.name}
                  </h3>
                  <div className="space-y-2">
                    {locZones.map((z) => (
                      <div
                        key={z.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-cream px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-ink">
                            {z.name}
                          </p>
                          <p className="text-xs font-extrabold text-brand">
                            {formatCOP(z.fee)}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label="Eliminar zona"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              await deleteZoneAction(z.id);
                              router.refresh();
                            })
                          }
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-ink-3 hover:bg-danger-soft hover:text-danger"
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB: WHATSAPP / ZERNIO */}
      {tab === "whatsapp" && (
        <div className="space-y-5">
          <Card className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-ink">
                  Estado de Zernio API v2
                </h2>
                <p className="mt-1 text-xs text-ink-3">
                  Configura el webhook en tu panel de Zernio apuntando a esta URL
                  (evento <code>message.received</code>):
                </p>
                <p className="mt-2 rounded-xl bg-cream px-3 py-2 font-mono text-xs text-brand select-all">
                  {webhookUrl}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={zernioConfigured ? "whatsapp" : "danger"}>
                  API Key: {zernioConfigured ? "Lista" : "Falta"}
                </Badge>
                <Badge variant={webhookSecretConfigured ? "green" : "warning"}>
                  HMAC Secret: {webhookSecretConfigured ? "Activo" : "Pendiente"}
                </Badge>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="soft"
                onClick={detectZernioChannels}
                disabled={syncLoading || !zernioConfigured}
              >
                <RefreshIcon className="h-3.5 w-3.5" />
                {syncLoading
                  ? "Consultando Zernio..."
                  : "Detectar números en Zernio"}
              </Button>
            </div>

            {remoteChannels.length > 0 && (
              <div className="mt-3 space-y-1.5 rounded-2xl bg-soft-green/60 p-3 text-xs">
                <p className="font-extrabold text-brand">
                  Cuentas WhatsApp encontradas en Zernio (copia el ID en su sede):
                </p>
                {remoteChannels.map((rc) => (
                  <div
                    key={rc.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface px-3 py-2"
                  >
                    <span>
                      <strong>{rc.label}</strong>
                      {rc.phone ? ` · ${rc.phone}` : ""} ({rc.status})
                    </span>
                    <code className="rounded bg-cream px-2 py-0.5 text-[11px] font-bold text-brand select-all">
                      {rc.id}
                    </code>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            {channels.map((ch) => {
              const draft = channelDrafts[ch.id] ?? {
                phone: ch.phone,
                zernioAccountId: ch.zernio_account_id ?? "",
              };
              return (
                <Card key={ch.id} className="p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-ink">
                      {ch.display_name}
                    </h3>
                    <Badge
                      variant={
                        ch.status === "connected" ? "whatsapp" : "warning"
                      }
                    >
                      {ch.status === "connected" ? "Conectado" : "Modo local"}
                    </Badge>
                  </div>
                  <div className="space-y-3">
                    <div>
                      <FieldLabel>Teléfono WhatsApp</FieldLabel>
                      <Input
                        value={draft.phone}
                        onChange={(e) =>
                          setChannelDrafts((prev) => ({
                            ...prev,
                            [ch.id]: { ...draft, phone: e.target.value },
                          }))
                        }
                      />
                    </div>
                    <div>
                      <FieldLabel>Zernio Account ID</FieldLabel>
                      <Input
                        placeholder="Pega aquí el accountId de Zernio"
                        value={draft.zernioAccountId}
                        onChange={(e) =>
                          setChannelDrafts((prev) => ({
                            ...prev,
                            [ch.id]: {
                              ...draft,
                              zernioAccountId: e.target.value,
                            },
                          }))
                        }
                      />
                    </div>
                    <Button
                      size="sm"
                      disabled={isPending}
                      onClick={() => handleSaveChannel(ch.id)}
                    >
                      Guardar conexión
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>

          <Card className="p-5">
            <h3 className="mb-2 text-sm font-extrabold text-ink">
              Últimos eventos de webhook recibidos
            </h3>
            {webhookEvents.length === 0 ? (
              <p className="text-xs text-ink-3">
                Todavía no se ha recibido ningún webhook de Zernio.
              </p>
            ) : (
              <div className="space-y-2">
                {webhookEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-cream px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-bold text-ink">{ev.event_type}</span>
                      <span className="ml-2 text-ink-3">
                        {formatDateTime(ev.created_at)}
                      </span>
                    </div>
                    <Badge variant={ev.error ? "danger" : "green"}>
                      {ev.error ? ev.error : "Procesado"}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB: SEDES Y EQUIPO */}
      {tab === "general" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="text-base font-extrabold text-ink">Sedes activas</h2>
            <p className="mt-1 text-xs text-ink-3">
              Cada sede tiene su línea de WhatsApp y solo ve sus datos.
            </p>
            <div className="mt-4 space-y-3">
              {locations.map((loc) => (
                <div
                  key={loc.id}
                  className="flex items-start gap-3 rounded-2xl bg-cream p-3.5"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-soft-green text-brand">
                    <PinIcon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-ink">{loc.name}</p>
                    {loc.address && (
                      <p className="text-xs text-ink-2">{loc.address}</p>
                    )}
                    {loc.phone && (
                      <p className="mt-1 text-xs font-semibold text-brand">
                        WhatsApp: {loc.phone}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="text-base font-extrabold text-ink">
              Cuentas del equipo
            </h2>
            <p className="mt-1 text-xs text-ink-3">
              Accesos con control RLS por rol en Supabase Auth.
            </p>
            <div className="mt-4 space-y-2.5">
              {profiles.map((profile) => (
                <div
                  key={profile.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-cream px-3.5 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink">
                      {profile.full_name || "Sin nombre"}
                    </p>
                    <p className="truncate text-xs text-ink-3">
                      {profile.email}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge
                      variant={profile.role === "admin" ? "mango" : "green"}
                    >
                      {profile.role === "admin"
                        ? "Dueños"
                        : (profile.location_name ?? "Sede")}
                    </Badge>
                    {!profile.is_active && (
                      <Badge variant="danger">Inactiva</Badge>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
