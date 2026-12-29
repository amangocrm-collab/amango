"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import {
  createChannelAction,
  deleteChannelAction,
  deleteProductAction,
  deleteQuickReplyAction,
  deleteZoneAction,
  disconnectChannelAction,
  saveProductAction,
  saveQuickReplyAction,
  saveZoneAction,
  toggleProductAvailabilityAction,
  updateChannelZernioAction,
} from "@/app/crm-actions";
import {
  CheckIcon,
  LockIcon,
  PhoneIcon,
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
  Textarea,
} from "@/components/ui";
import { formatCOP, formatDateTime } from "@/lib/format";

export type SettingsTab =
  | "whatsapp"
  | "respuestas"
  | "meta"
  | "menu"
  | "zonas"
  | "general";

export type SettingsQuickReply = {
  id: string;
  shortcut: string;
  title: string;
  body: string;
  position: number;
};

export type MetaOrderLog = {
  id: string;
  code: string;
  total: number;
  meta_event_id: string | null;
  meta_purchase_status: "none" | "pending" | "sending" | "sent" | "failed";
  meta_purchase_eligible_at: string | null;
  meta_purchase_sent_at: string | null;
  meta_purchase_error: string | null;
  has_web_attribution: boolean;
  contact_name: string;
  location_name: string;
};

export type MetaWebAttributionLog = {
  id: string;
  order_ref: string;
  client_name: string;
  phone: string;
  total: number;
  has_fbp: boolean;
  has_fbc: boolean;
  matched: boolean;
  location_name: string;
  created_at: string;
};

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

export type PendingWhatsAppSelection = {
  channelId: string;
  connectionId: string;
  completionToken: string;
};

const WA_ERROR_MESSAGES: Record<string, string> = {
  connection_cancelled: "Cancelaste la conexión en Meta. Puedes intentarlo de nuevo cuando quieras.",
  whatsapp_number_already_connected: "Ese número de WhatsApp ya está conectado a otra cuenta.",
  whatsapp_coexistence_not_registered: "Ese número no está activo en la app WhatsApp Business. Prueba el modo Solo API o actívalo en WhatsApp Business primero.",
  whatsapp_error: "Meta devolvió un error al autorizar WhatsApp. Intenta de nuevo.",
  save_failed: "Se autorizó en Meta, pero hubo un error guardando en la base de datos. Usa 'Detectar números' para vincularlo.",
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
  metaPixelId = "2801576410210224",
  metaCapiMode = "proxy",
  metaOrders = [],
  webAttributions = [],
  quickReplies = [],
  initialTab = "whatsapp",
  waOk = false,
  waError = null,
  pendingSelection = null,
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
  metaPixelId?: string;
  metaCapiMode?: "direct" | "proxy" | "none";
  metaOrders?: MetaOrderLog[];
  webAttributions?: MetaWebAttributionLog[];
  quickReplies?: SettingsQuickReply[];
  initialTab?: SettingsTab;
  waOk?: boolean;
  waError?: string | null;
  pendingSelection?: PendingWhatsAppSelection | null;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [notice, setNotice] = useState<string | null>(() => {
    if (waOk) return "¡Línea de WhatsApp conectada correctamente! Ya puedes recibir y responder mensajes desde la Bandeja.";
    if (waError) return WA_ERROR_MESSAGES[waError] ?? `No se pudo conectar WhatsApp (${waError}).`;
    return null;
  });
  const [noticeTone, setNoticeTone] = useState<"ok" | "error">(
    waError ? "error" : "ok",
  );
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

  // Nueva / editar respuesta rápida
  const [qrEditId, setQrEditId] = useState<string | null>(null);
  const [qrShortcut, setQrShortcut] = useState("");
  const [qrTitle, setQrTitle] = useState("");
  const [qrBody, setQrBody] = useState("");

  // Nueva línea de WhatsApp
  const [newChLoc, setNewChLoc] = useState(locations[0]?.id ?? "");
  const [newChName, setNewChName] = useState("");
  const [newChPhone, setNewChPhone] = useState("");

  // Conexión directa WhatsApp por tarjeta
  const [onboardingByChannel, setOnboardingByChannel] = useState<
    Record<string, "business_app" | "api">
  >({});
  const [connectingChannelId, setConnectingChannelId] = useState<string | null>(
    null,
  );

  // Selector si Meta devolvió múltiples números
  const [selectionOptions, setSelectionOptions] = useState<
    Array<{ id: string; label: string; phone: string | null }>
  >([]);
  const [selectionLoading, setSelectionLoading] = useState(
    Boolean(pendingSelection),
  );

  // Canales Zernio (edición manual / detección)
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
  const [metaSyncing, setMetaSyncing] = useState(false);

  async function triggerMetaSync(payload: {
    retryFailed?: boolean;
    orderId?: string;
    force?: boolean;
  }) {
    setMetaSyncing(true);
    setNotice(null);
    try {
      const res = await fetch("/api/meta/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        sent?: number | boolean;
        failed?: number;
        checked?: number;
        error?: string;
        skipped?: string;
      };
      if (!res.ok) {
        showNotice(data.error ?? "Error sincronizando con Meta.", "error");
      } else if (payload.orderId) {
        showNotice(
          data.sent
            ? "Evento Purchase enviado a Meta CAPI correctamente."
            : data.error
              ? `Meta devolvió error: ${data.error}`
              : "El pedido ya había sido procesado.",
          data.error ? "error" : "ok",
        );
      } else {
        showNotice(
          `Sincronización Meta: ${data.sent ?? 0} enviado(s), ${data.failed ?? 0} con error.`,
          (Number(data.failed) || 0) > 0 ? "error" : "ok",
        );
      }
      router.refresh();
    } catch {
      showNotice("Error de red sincronizando con Meta.", "error");
    } finally {
      setMetaSyncing(false);
    }
  }

  useEffect(() => {
    if (!pendingSelection) return;
    let cancelled = false;

    async function loadOptions() {
      try {
        const res = await fetch(
          `/api/zernio/whatsapp/complete?connectionId=${encodeURIComponent(
            pendingSelection!.connectionId,
          )}`,
        );
        const data = (await res.json()) as {
          options?: Array<{ id: string; label: string; phone: string | null }>;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          setNoticeTone("error");
          setNotice(data.error ?? "No se pudieron cargar los números de Meta.");
        } else {
          setSelectionOptions(data.options ?? []);
        }
      } catch {
        if (!cancelled) {
          setNoticeTone("error");
          setNotice("Error cargando los números disponibles de WhatsApp.");
        }
      } finally {
        if (!cancelled) setSelectionLoading(false);
      }
    }

    void loadOptions();
    return () => {
      cancelled = true;
    };
  }, [pendingSelection]);

  function showNotice(msg: string, tone: "ok" | "error" = "ok") {
    setNoticeTone(tone);
    setNotice(msg);
  }

  async function handleConnectWhatsApp(channelId: string) {
    setConnectingChannelId(channelId);
    setNotice(null);
    const onboarding = onboardingByChannel[channelId] ?? "business_app";

    try {
      const res = await fetch("/api/zernio/whatsapp/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channelId, onboarding }),
      });
      const data = (await res.json()) as { authUrl?: string; error?: string };
      if (!res.ok || !data.authUrl) {
        showNotice(
          data.error ?? "No se pudo abrir la autorización de WhatsApp.",
          "error",
        );
        setConnectingChannelId(null);
        return;
      }
      window.location.assign(data.authUrl);
    } catch {
      showNotice("Error de red iniciando la conexión con Meta/Zernio.", "error");
      setConnectingChannelId(null);
    }
  }

  async function handlePickOption(optionId: string) {
    if (!pendingSelection) return;
    setSelectionLoading(true);
    try {
      const res = await fetch("/api/zernio/whatsapp/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelId: pendingSelection.channelId,
          connectionId: pendingSelection.connectionId,
          optionId,
          completionToken: pendingSelection.completionToken,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        showNotice(data.error ?? "No se pudo enlazar ese número.", "error");
        setSelectionLoading(false);
        return;
      }
      router.replace("/ajustes?tab=whatsapp&wa_ok=1");
      router.refresh();
    } catch {
      showNotice("Error de red al confirmar el número.", "error");
      setSelectionLoading(false);
    }
  }

  function handleSaveQuickReply(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveQuickReplyAction({
        id: qrEditId ?? undefined,
        shortcut: qrShortcut,
        title: qrTitle,
        body: qrBody,
      });
      if (res.ok) {
        setQrEditId(null);
        setQrShortcut("");
        setQrTitle("");
        setQrBody("");
        showNotice(
          qrEditId
            ? "Respuesta rápida actualizada."
            : "Respuesta rápida creada.",
        );
        router.refresh();
      } else {
        showNotice(res.error, "error");
      }
    });
  }

  function handleAddChannel(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createChannelAction({
        locationId: newChLoc || locations[0]?.id || "",
        displayName: newChName,
        phone: newChPhone,
      });
      if (res.ok) {
        setNewChName("");
        setNewChPhone("");
        showNotice(
          "Línea agregada. Ahora pulsa 'Conectar WhatsApp' en su tarjeta para enlazarla con Meta.",
        );
        router.refresh();
      } else {
        showNotice(res.error, "error");
      }
    });
  }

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
        showNotice("Producto agregado al menú.");
        router.refresh();
      } else {
        showNotice(res.error, "error");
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
        showNotice("Zona de domicilio guardada.");
        router.refresh();
      } else {
        showNotice(res.error, "error");
      }
    });
  }

  function handleSaveChannel(channelId: string, override?: { phone?: string; zernioAccountId?: string }) {
    const draft = channelDrafts[channelId] ?? { phone: "", zernioAccountId: "" };
    startTransition(async () => {
      const res = await updateChannelZernioAction({
        channelId,
        phone: override?.phone ?? draft.phone,
        zernioAccountId: override?.zernioAccountId ?? draft.zernioAccountId,
      });
      showNotice(
        res.ok ? "Línea de WhatsApp guardada." : res.error,
        res.ok ? "ok" : "error",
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
        showNotice(data.error ?? "No se pudo consultar Zernio.", "error");
      } else {
        setRemoteChannels(data.channels ?? []);
        showNotice(
          data.channels?.length
            ? `Se encontraron ${data.channels.length} número(s) en tu cuenta de Zernio. Asígnalo a la sede que corresponda.`
            : "Aún no tienes números conectados en Zernio. Pulsa 'Conectar WhatsApp' en la sede que quieras activar.",
        );
      }
    } catch {
      showNotice("Error de red consultando Zernio.", "error");
    } finally {
      setSyncLoading(false);
    }
  }

  const connectedCount = channels.filter((c) => c.status === "connected").length;
  const pickTargetChannel = pendingSelection
    ? channels.find((c) => c.id === pendingSelection.channelId)
    : null;

  return (
    <div>
      <PageHeader
        title="Ajustes"
        subtitle="Conecta tus números de WhatsApp, edita el menú y ajusta tarifas de domicilio."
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
            ["whatsapp", `WhatsApp (${connectedCount}/${channels.length})`],
            ["respuestas", `Respuestas (${quickReplies.length})`],
            ["meta", `Meta Pixel · CAPI`],
            ["menu", `Menú (${products.length})`],
            ["zonas", `Zonas domicilio (${zones.length})`],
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
        <div
          className={`mb-4 rounded-2xl px-4 py-3 text-xs font-bold ${
            noticeTone === "error"
              ? "border border-danger/20 bg-danger-soft text-danger"
              : "bg-soft-yellow text-brand-deep"
          }`}
        >
          {notice}
        </div>
      )}

      {/* TAB: WHATSAPP DIRECTO DESDE EL CRM */}
      {tab === "whatsapp" && (
        <div className="space-y-5">
          {/* Selector automático cuando Meta devuelve varios números */}
          {pendingSelection && (
            <Card className="border-2 border-mango bg-soft-yellow/60 p-5">
              <h2 className="text-sm font-extrabold text-brand-deep">
                Elige el número de WhatsApp para{" "}
                {pickTargetChannel?.display_name ?? "esta sede"}
              </h2>
              <p className="mt-1 text-xs text-ink-2">
                Tu cuenta de Meta tiene varios números disponibles. Toca el que
                quieres enlazar:
              </p>
              {selectionLoading ? (
                <p className="mt-3 text-xs font-bold text-brand">
                  Cargando números...
                </p>
              ) : (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {selectionOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handlePickOption(opt.id)}
                      className="flex cursor-pointer items-center justify-between rounded-2xl border border-line bg-surface p-3.5 text-left transition hover:border-brand-mid"
                    >
                      <div>
                        <p className="text-sm font-extrabold text-ink">
                          {opt.label}
                        </p>
                        {opt.phone && (
                          <p className="text-xs font-semibold text-brand">
                            {opt.phone}
                          </p>
                        )}
                      </div>
                      <Badge variant="whatsapp">Elegir</Badge>
                    </button>
                  ))}
                  {selectionOptions.length === 0 && (
                    <p className="text-xs text-danger">
                      No se encontraron números disponibles en esa sesión.
                    </p>
                  )}
                </div>
              )}
            </Card>
          )}

          {/* Tarjetas de conexión directa por sede */}
          <div className="grid gap-4 lg:grid-cols-2">
            {channels.map((ch) => {
              const draft = channelDrafts[ch.id] ?? {
                phone: ch.phone,
                zernioAccountId: ch.zernio_account_id ?? "",
              };
              const onboarding =
                onboardingByChannel[ch.id] ?? "business_app";
              const isConnected =
                ch.status === "connected" && Boolean(ch.zernio_account_id);
              const isConnecting = connectingChannelId === ch.id;

              return (
                <Card key={ch.id} className="flex flex-col justify-between p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-extrabold tracking-wider text-ink-3 uppercase">
                          {ch.location_name}
                        </p>
                        <h3 className="text-base font-extrabold text-ink">
                          {ch.display_name}
                        </h3>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs font-bold text-brand">
                          <PhoneIcon className="h-3.5 w-3.5" />
                          {ch.phone}
                        </p>
                      </div>
                      <Badge variant={isConnected ? "whatsapp" : "warning"}>
                        {isConnected ? (
                          <>
                            <CheckIcon className="h-3 w-3" /> Conectado
                          </>
                        ) : (
                          "Sin conectar"
                        )}
                      </Badge>
                    </div>

                    {/* Modo de conexión */}
                    <div className="mt-4">
                      <FieldLabel>Cómo quieres conectar este número</FieldLabel>
                      <div className="grid gap-1.5 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() =>
                            setOnboardingByChannel((prev) => ({
                              ...prev,
                              [ch.id]: "business_app",
                            }))
                          }
                          className={`cursor-pointer rounded-xl border px-3 py-2 text-left text-xs transition ${
                            onboarding === "business_app"
                              ? "border-brand-mid bg-soft-green font-bold text-brand"
                              : "border-line bg-cream text-ink-2"
                          }`}
                        >
                          <p className="font-extrabold">📱 Con app en celular</p>
                          <p className="mt-0.5 text-[11px] opacity-80">
                            Sigues usando WhatsApp Business y sincronizas por QR
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setOnboardingByChannel((prev) => ({
                              ...prev,
                              [ch.id]: "api",
                            }))
                          }
                          className={`cursor-pointer rounded-xl border px-3 py-2 text-left text-xs transition ${
                            onboarding === "api"
                              ? "border-brand-mid bg-soft-green font-bold text-brand"
                              : "border-line bg-cream text-ink-2"
                          }`}
                        >
                          <p className="font-extrabold">☁️ Solo API / Nuevo</p>
                          <p className="mt-0.5 text-[11px] opacity-80">
                            Número dedicado exclusivo para el CRM
                          </p>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Acciones principales */}
                  <div className="mt-4 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        disabled={!zernioConfigured || isConnecting}
                        onClick={() => handleConnectWhatsApp(ch.id)}
                        className="flex-1"
                      >
                        {isConnecting
                          ? "Abriendo Meta..."
                          : isConnected
                            ? "Reconectar WhatsApp"
                            : "Conectar WhatsApp"}
                      </Button>

                      {isConnected && (
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              const res = await disconnectChannelAction(ch.id);
                              showNotice(
                                res.ok
                                  ? "Línea desconectada del CRM."
                                  : res.error,
                                res.ok ? "ok" : "error",
                              );
                              router.refresh();
                            })
                          }
                        >
                          Desconectar
                        </Button>
                      )}

                      {channels.length > 2 && !isConnected && (
                        <button
                          type="button"
                          aria-label="Eliminar línea"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              const res = await deleteChannelAction(ch.id);
                              showNotice(
                                res.ok ? "Línea eliminada." : res.error,
                                res.ok ? "ok" : "error",
                              );
                              router.refresh();
                            })
                          }
                          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-ink-3 hover:bg-danger-soft hover:text-danger"
                        >
                          <TrashIcon className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    {/* Ajuste manual opcional */}
                    <details className="rounded-xl bg-cream/80 px-3 py-2 text-xs">
                      <summary className="cursor-pointer font-bold text-ink-2">
                        Editar número o vincular manualmente
                      </summary>
                      <div className="mt-2.5 space-y-2">
                        <div>
                          <FieldLabel>Teléfono</FieldLabel>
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
                          <FieldLabel>Account ID (opcional)</FieldLabel>
                          <Input
                            placeholder="Se llena solo al conectar arriba"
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
                          size="xs"
                          variant="soft"
                          disabled={isPending}
                          onClick={() => handleSaveChannel(ch.id)}
                        >
                          Guardar datos
                        </Button>
                      </div>
                    </details>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Agregar otra línea de WhatsApp */}
          <Card className="p-5">
            <h2 className="mb-1 text-sm font-extrabold text-ink">
              Agregar otro número de WhatsApp
            </h2>
            <p className="mb-3 text-xs text-ink-3">
              Registra una línea nueva para cualquiera de tus sedes y luego pulsa{" "}
              <strong>Conectar WhatsApp</strong> en su tarjeta.
            </p>
            <form
              onSubmit={handleAddChannel}
              className="grid gap-3 sm:grid-cols-4"
            >
              <div>
                <FieldLabel>Sede</FieldLabel>
                <Select
                  value={newChLoc}
                  onChange={(e) => setNewChLoc(e.target.value)}
                >
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <FieldLabel>Nombre de la línea</FieldLabel>
                <Input
                  required
                  placeholder="Ej. WhatsApp Domicilios 76"
                  value={newChName}
                  onChange={(e) => setNewChName(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel>Número WhatsApp</FieldLabel>
                <Input
                  required
                  placeholder="Ej. +57 300 123 4567"
                  value={newChPhone}
                  onChange={(e) => setNewChPhone(e.target.value)}
                />
              </div>
              <div className="flex items-end">
                <Button type="submit" disabled={isPending} className="w-full">
                  <PlusIcon className="h-4 w-4" />
                  Agregar línea
                </Button>
              </div>
            </form>
          </Card>

          {/* Sincronización y estado del webhook */}
          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-ink">
                  Estado de recepción de mensajes
                </h2>
                <p className="mt-0.5 text-xs text-ink-3">
                  Los mensajes entrantes llegan automáticamente a este CRM por
                  Zernio API v2.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={zernioConfigured ? "whatsapp" : "danger"}>
                  Zernio: {zernioConfigured ? "Activo" : "Sin clave"}
                </Badge>
                <Badge variant={webhookSecretConfigured ? "green" : "warning"}>
                  Webhook firmado: {webhookSecretConfigured ? "Sí" : "Pendiente"}
                </Badge>
                <Button
                  size="xs"
                  variant="soft"
                  onClick={detectZernioChannels}
                  disabled={syncLoading || !zernioConfigured}
                >
                  <RefreshIcon className="h-3.5 w-3.5" />
                  {syncLoading ? "Buscando..." : "Importar ya conectados"}
                </Button>
              </div>
            </div>

            {remoteChannels.length > 0 && (
              <div className="mt-4 space-y-2 rounded-2xl bg-soft-green/60 p-3.5 text-xs">
                <p className="font-extrabold text-brand">
                  Números ya activos en tu cuenta Zernio (vincúlalos en 1 clic):
                </p>
                {remoteChannels.map((rc) => (
                  <div
                    key={rc.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface p-3"
                  >
                    <div>
                      <p className="font-extrabold text-ink">{rc.label}</p>
                      <p className="text-[11px] text-ink-3">
                        {rc.phone ?? rc.id} · {rc.status}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {channels.map((ch) => (
                        <Button
                          key={ch.id}
                          size="xs"
                          variant="mango"
                          disabled={isPending}
                          onClick={() =>
                            handleSaveChannel(ch.id, {
                              phone: rc.phone ?? ch.phone,
                              zernioAccountId: rc.id,
                            })
                          }
                        >
                          Usar en {ch.location_name.replace(/^Sede\s+/i, "")}
                        </Button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {webhookEvents.length > 0 && (
              <div className="mt-4 border-t border-line pt-3">
                <p className="mb-2 text-[11px] font-extrabold tracking-wider text-ink-3 uppercase">
                  Últimos eventos recibidos
                </p>
                <div className="space-y-1.5">
                  {webhookEvents.slice(0, 5).map((ev) => (
                    <div
                      key={ev.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-cream px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-bold text-ink">
                          {ev.event_type}
                        </span>
                        <span className="ml-2 text-ink-3">
                          {formatDateTime(ev.created_at)}
                        </span>
                      </div>
                      <Badge variant={ev.error ? "danger" : "green"}>
                        {ev.error ? ev.error : "OK"}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB: RESPUESTAS RÁPIDAS */}
      {tab === "respuestas" && (
        <div className="space-y-5">
          <Card className="p-5">
            <h2 className="mb-1 text-sm font-extrabold text-ink">
              {qrEditId
                ? "Editar respuesta rápida"
                : "Agregar respuesta rápida"}
            </h2>
            <p className="mb-3 text-xs text-ink-3">
              Aparecen como botones en la Bandeja y también se activan al escribir
              su <strong>palabra corta</strong> (con o sin <code>/</code>).
            </p>
            <form onSubmit={handleSaveQuickReply} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <FieldLabel>Palabra corta (atajo)</FieldLabel>
                  <Input
                    required
                    placeholder="Ej. promos, horario, chamoy"
                    value={qrShortcut}
                    onChange={(e) => setQrShortcut(e.target.value)}
                  />
                </div>
                <div>
                  <FieldLabel>Nombre del botón</FieldLabel>
                  <Input
                    required
                    placeholder="Ej. Promociones"
                    value={qrTitle}
                    onChange={(e) => setQrTitle(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <FieldLabel>Mensaje completo</FieldLabel>
                <Textarea
                  required
                  rows={4}
                  placeholder="Texto que se insertará en el chat..."
                  value={qrBody}
                  onChange={(e) => setQrBody(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={isPending}>
                  {qrEditId ? "Guardar cambios" : "Crear respuesta"}
                </Button>
                {qrEditId && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setQrEditId(null);
                      setQrShortcut("");
                      setQrTitle("");
                      setQrBody("");
                    }}
                  >
                    Cancelar edición
                  </Button>
                )}
              </div>
            </form>
          </Card>

          <div className="grid gap-3 sm:grid-cols-2">
            {quickReplies.map((qr) => (
              <Card key={qr.id} className="flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="mango">/{qr.shortcut}</Badge>
                      <h3 className="text-sm font-extrabold text-ink">
                        {qr.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        size="xs"
                        variant="soft"
                        type="button"
                        onClick={() => {
                          setQrEditId(qr.id);
                          setQrShortcut(qr.shortcut);
                          setQrTitle(qr.title);
                          setQrBody(qr.body);
                        }}
                      >
                        Editar
                      </Button>
                      <button
                        type="button"
                        aria-label="Eliminar respuesta"
                        disabled={isPending}
                        onClick={() =>
                          startTransition(async () => {
                            await deleteQuickReplyAction(qr.id);
                            router.refresh();
                          })
                        }
                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-ink-3 hover:bg-danger-soft hover:text-danger"
                      >
                        <TrashIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-ink-2">
                    {qr.body}
                  </p>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* TAB: META PIXEL & CONVERSIONS API */}
      {tab === "meta" && (
        <div className="space-y-5">
          <Card className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-ink">
                  Meta Pixel & Conversions API (compartido con amangocol.com)
                </h2>
                <p className="mt-1 text-xs text-ink-3">
                  La web registra <code>PageView</code>, <code>ViewContent</code>,{" "}
                  <code>AddToCart</code>, <code>InitiateCheckout</code> y{" "}
                  <code>Contact</code>. El evento <strong>Purchase</strong> ahora se
                  envía únicamente desde este CRM cuando confirmas{" "}
                  <strong>✓ Venta</strong> y pasan los 5 minutos de seguridad.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Badge variant="whatsapp">Pixel ID: {metaPixelId}</Badge>
                  <Badge variant={metaCapiMode === "none" ? "danger" : "green"}>
                    CAPI:{" "}
                    {metaCapiMode === "direct"
                      ? "Graph API directa"
                      : metaCapiMode === "proxy"
                        ? "Proxy Cloudflare (amango-meta)"
                        : "Sin configurar"}
                  </Badge>
                </div>
              </div>
              <Button
                size="sm"
                variant="soft"
                disabled={metaSyncing}
                onClick={() => triggerMetaSync({ retryFailed: true })}
              >
                <RefreshIcon className="h-3.5 w-3.5" />
                {metaSyncing
                  ? "Sincronizando..."
                  : "Sincronizar con Meta ahora"}
              </Button>
            </div>
          </Card>

          {/* Compras enviadas o pendientes hacia Meta */}
          <Card className="p-5">
            <h3 className="mb-3 text-sm font-extrabold text-ink">
              Eventos Purchase hacia Meta ({metaOrders.length})
            </h3>
            {metaOrders.length === 0 ? (
              <p className="text-xs text-ink-3">
                Cuando marques ✓ Venta en un chat, aparecerá aquí en espera de los 5
                minutos y luego se enviará a Meta CAPI.
              </p>
            ) : (
              <div className="space-y-2">
                {metaOrders.map((mo) => (
                  <div
                    key={mo.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-cream px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-extrabold text-ink">
                        {mo.code} · {mo.contact_name} ·{" "}
                        <span className="text-brand">{formatCOP(mo.total)}</span>
                      </p>
                      <p className="text-[11px] text-ink-3">
                        {mo.location_name} · Event ID:{" "}
                        <code>{mo.meta_event_id ?? mo.code}</code>
                        {mo.has_web_attribution ? " · Con atribución web (_fbp/_fbc)" : " · Venta directa WhatsApp"}
                      </p>
                      {mo.meta_purchase_error && (
                        <p className="mt-0.5 text-[11px] font-bold text-danger">
                          {mo.meta_purchase_error}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {mo.meta_purchase_status === "sent" && (
                        <Badge variant="whatsapp">
                          <CheckIcon className="h-3 w-3" /> Enviado a Meta
                        </Badge>
                      )}
                      {mo.meta_purchase_status === "pending" && (
                        <>
                          <Badge variant="mango">Ventana 5 min</Badge>
                          <Button
                            size="xs"
                            variant="soft"
                            disabled={metaSyncing}
                            onClick={() =>
                              triggerMetaSync({ orderId: mo.id, force: true })
                            }
                          >
                            Enviar ya
                          </Button>
                        </>
                      )}
                      {mo.meta_purchase_status === "failed" && (
                        <>
                          <Badge variant="danger">Error</Badge>
                          <Button
                            size="xs"
                            variant="soft"
                            disabled={metaSyncing}
                            onClick={() =>
                              triggerMetaSync({ orderId: mo.id, force: true })
                            }
                          >
                            Reintentar
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Pedidos recibidos desde amangocol.com */}
          <Card className="p-5">
            <h3 className="mb-3 text-sm font-extrabold text-ink">
              Últimos pedidos iniciados en amangocol.com ({webAttributions.length})
            </h3>
            {webAttributions.length === 0 ? (
              <p className="text-xs text-ink-3">
                Cuando un cliente pulse &ldquo;Enviar pedido por WhatsApp&rdquo; en
                la web actualizada, aquí aparecerá con su `_fbp`/`_fbc` listo para
                enlazar al confirmar la venta.
              </p>
            ) : (
              <div className="space-y-2">
                {webAttributions.map((wa) => (
                  <div
                    key={wa.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-cream px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-ink">
                        {wa.client_name} ({wa.phone}) ·{" "}
                        <span className="text-brand">{formatCOP(wa.total)}</span>
                      </p>
                      <p className="text-[11px] text-ink-3">
                        {wa.order_ref} · {wa.location_name} ·{" "}
                        {formatDateTime(wa.created_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {wa.has_fbp && <Badge variant="neutral">_fbp</Badge>}
                      {wa.has_fbc && <Badge variant="mango">_fbc (Anuncio)</Badge>}
                      <Badge variant={wa.matched ? "green" : "warning"}>
                        {wa.matched ? "Venta enlazada" : "Esperando venta"}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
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
