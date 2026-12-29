"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  addContactNoteAction,
  createContactAndChatAction,
  deleteContactNoteAction,
  markConversationNotSoldAction,
  markConversationReadAction,
  markConversationSoldAction,
  sendMessageAction,
  undoConversationSaleAction,
  updateContactAction,
} from "@/app/crm-actions";
import {
  BackIcon,
  BagIcon,
  CloseIcon,
  InboxIcon,
  PhoneIcon,
  PlusIcon,
  SearchIcon,
  SendIcon,
  TrashIcon,
  UserIcon,
} from "@/components/icons";
import {
  OrderCreatorModal,
  type CatalogProduct,
  type ZoneOption,
} from "@/components/order-creator-modal";
import { SaleControls, SaleCounterBadge } from "@/components/sale-controls";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Input,
  Select,
} from "@/components/ui";
import type { Location } from "@/lib/auth";
import {
  formatClock,
  formatCOP,
  formatDateTime,
  formatTimeAgo,
  PAYMENT_METHOD_LABELS,
} from "@/lib/format";
import {
  parseAmangoWhatsAppOrder,
  type ParsedWhatsAppOrder,
} from "@/lib/order-parser";

export type InboxConversation = {
  id: string;
  location_id: string;
  location_name: string;
  channel_connected: boolean;
  status: "open" | "pending" | "closed";
  unread_count: number;
  last_message_at: string;
  last_message_preview: string;
  sale_status: "pending" | "sold" | "not_sold";
  sale_marked_at: string | null;
  parsed_order: ParsedWhatsAppOrder | null;
  contact: {
    id: string;
    location_id: string;
    full_name: string;
    phone: string;
    tags: string[];
    default_address: string | null;
    default_zone_id: string | null;
    orders_count: number;
    total_spent: number;
  };
};

export type InboxMessage = {
  id: string;
  conversation_id: string;
  direction: "in" | "out";
  sender_type: "contact" | "staff" | "system";
  body: string;
  status: string;
  created_at: string;
};

export type InboxNote = {
  id: string;
  contact_id: string;
  body: string;
  author_name: string;
  created_at: string;
};

export type InboxOrderSummary = {
  id: string;
  code: string;
  contact_id: string;
  stage_name: string;
  stage_kind: "open" | "won" | "lost";
  total: number;
  payment_method: keyof typeof PAYMENT_METHOD_LABELS;
  payment_status: "pending" | "paid";
  created_at: string;
};

export type QuickReplyItem = {
  id: string;
  shortcut: string;
  title: string;
  body: string;
};

function stripAccents(str: string) {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function InboxView({
  conversations,
  messages,
  notes,
  orders,
  products,
  zones,
  quickReplies,
  locations,
  isAdmin,
  initialChatId,
}: {
  conversations: InboxConversation[];
  messages: InboxMessage[];
  notes: InboxNote[];
  orders: InboxOrderSummary[];
  products: CatalogProduct[];
  zones: ZoneOption[];
  quickReplies: QuickReplyItem[];
  locations: Location[];
  isAdmin: boolean;
  initialChatId?: string | null;
}) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (initialChatId && conversations.some((c) => c.id === initialChatId)) {
      return initialChatId;
    }
    return conversations[0]?.id ?? null;
  });
  const [mobileShowChat, setMobileShowChat] = useState(Boolean(initialChatId));
  const [showProfile, setShowProfile] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"open" | "closed">("open");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const [dismissedAtDraft, setDismissedAtDraft] = useState<string | null>(null);
  const [highlightIdx, setHighlightIdx] = useState(0);

  // Detectar palabra corta (con o sin '/') para sugerir respuestas rápidas
  const quickSuggestions = useMemo(() => {
    if (!quickReplies.length || dismissedAtDraft === draft) return [];
    const trimmed = draft.trim();
    if (!trimmed || trimmed.includes("\n") || /\s/.test(trimmed)) return [];

    const hasSlash = trimmed.startsWith("/");
    const token = stripAccents(hasSlash ? trimmed.slice(1) : trimmed);

    if (hasSlash && token.length === 0) return quickReplies;
    if (!hasSlash && token.length < 2) return [];

    return quickReplies.filter((qr) => {
      const sc = stripAccents(qr.shortcut);
      const ti = stripAccents(qr.title);
      return (
        sc.startsWith(token) ||
        sc.includes(token) ||
        ti.includes(token)
      );
    });
  }, [draft, quickReplies, dismissedAtDraft]);

  function insertQuickReply(reply: QuickReplyItem) {
    setDraft(reply.body);
    setDismissedAtDraft(reply.body);
    setHighlightIdx(0);
    window.requestAnimationFrame(() => {
      const el = composerRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(reply.body.length, reply.body.length);
      }
    });
  }

  // Estado formulario ficha de contacto
  const activeConv = useMemo(
    () =>
      conversations.find((c) => c.id === selectedId) ??
      conversations[0] ??
      null,
    [conversations, selectedId],
  );

  const [editName, setEditName] = useState(
    () => activeConv?.contact.full_name ?? "",
  );
  const [editPhone, setEditPhone] = useState(
    () => activeConv?.contact.phone ?? "",
  );
  const [editAddress, setEditAddress] = useState(
    () => activeConv?.contact.default_address ?? "",
  );
  const [editZoneId, setEditZoneId] = useState(
    () => activeConv?.contact.default_zone_id ?? "",
  );
  const [editTags, setEditTags] = useState(
    () => activeConv?.contact.tags.join(", ") ?? "",
  );
  const [newNote, setNewNote] = useState("");

  function syncContactForm(conv: InboxConversation) {
    setEditName(conv.contact.full_name);
    setEditPhone(conv.contact.phone);
    setEditAddress(conv.contact.default_address ?? "");
    setEditZoneId(conv.contact.default_zone_id ?? "");
    setEditTags(conv.contact.tags.join(", "));
  }

  // Nuevo chat manual
  const [newChatLoc, setNewChatLoc] = useState(locations[0]?.id ?? "");
  const [newChatName, setNewChatName] = useState("");
  const [newChatPhone, setNewChatPhone] = useState("");
  const [newChatAddr, setNewChatAddr] = useState("");
  const [newChatErr, setNewChatErr] = useState<string | null>(null);

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((c) => {
      const isClosed = c.status === "closed";
      if (statusFilter === "open" && isClosed) return false;
      if (statusFilter === "closed" && !isClosed) return false;
      if (!q) return true;
      return (
        c.contact.full_name.toLowerCase().includes(q) ||
        c.contact.phone.toLowerCase().includes(q) ||
        c.last_message_preview.toLowerCase().includes(q)
      );
    });
  }, [conversations, statusFilter, search]);

  const openCount = useMemo(
    () => conversations.filter((c) => c.status !== "closed").length,
    [conversations],
  );
  const closedCount = conversations.length - openCount;

  // Mapa de pedidos parseados por conversación (guardado en BD o detectado de sus mensajes)
  const parsedOrderByConv = useMemo(() => {
    const map = new Map<string, ParsedWhatsAppOrder>();
    for (const c of conversations) {
      if (c.parsed_order) {
        map.set(c.id, c.parsed_order);
        continue;
      }
      const convMsgs = messages.filter((m) => m.conversation_id === c.id);
      for (let i = convMsgs.length - 1; i >= 0; i--) {
        const parsed = parseAmangoWhatsAppOrder(convMsgs[i].body);
        if (parsed) {
          map.set(c.id, parsed);
          break;
        }
      }
    }
    return map;
  }, [conversations, messages]);

  const activeParsedOrder = activeConv
    ? (parsedOrderByConv.get(activeConv.id) ?? null)
    : null;

  function handleMarkSold(conv: InboxConversation) {
    setFeedback(null);
    startTransition(async () => {
      const res = await markConversationSoldAction({
        conversationId: conv.id,
      });
      if (!res.ok) {
        setFeedback(res.error);
      } else if (res.data) {
        setFeedback(
          res.data.total > 0
            ? `Venta registrada (${formatCOP(res.data.total)}). +1 a ${conv.contact.full_name}. Se cerrará en 5 min.`
            : `Venta registrada (+1 a ${conv.contact.full_name}). Se cerrará en 5 min.`,
        );
      }
      router.refresh();
    });
  }

  function handleMarkNotSold(conv: InboxConversation) {
    setFeedback(null);
    startTransition(async () => {
      const res = await markConversationNotSoldAction(conv.id);
      if (!res.ok) setFeedback(res.error);
      router.refresh();
    });
  }

  function handleUndoSale(conv: InboxConversation) {
    setFeedback(null);
    startTransition(async () => {
      const res = await undoConversationSaleAction(conv.id);
      if (!res.ok) {
        setFeedback(res.error);
      } else {
        setFeedback(`Venta revertida para ${conv.contact.full_name}.`);
      }
      router.refresh();
    });
  }

  const activeMessages = useMemo(
    () =>
      activeConv
        ? messages.filter((m) => m.conversation_id === activeConv.id)
        : [],
    [messages, activeConv],
  );

  const activeNotes = useMemo(
    () =>
      activeConv
        ? notes.filter((n) => n.contact_id === activeConv.contact.id)
        : [],
    [notes, activeConv],
  );

  const activeOrders = useMemo(
    () =>
      activeConv
        ? orders.filter((o) => o.contact_id === activeConv.contact.id)
        : [],
    [orders, activeConv],
  );

  const contactZones = useMemo(
    () =>
      activeConv
        ? zones.filter(
            (z) => z.is_active && z.location_id === activeConv.location_id,
          )
        : [],
    [zones, activeConv],
  );

  // Solo desplazamos el contenedor interno de mensajes (nunca la tarjeta padre)
  useEffect(() => {
    const el = messagesScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [activeMessages.length, activeConv?.id]);

  function openConversation(conv: InboxConversation) {
    setSelectedId(conv.id);
    syncContactForm(conv);
    setMobileShowChat(true);
    setFeedback(null);
    if (conv.unread_count > 0) {
      startTransition(async () => {
        await markConversationReadAction(conv.id);
        router.refresh();
      });
    }
  }

  function handleSend(e?: React.FormEvent) {
    e?.preventDefault();
    if (!activeConv || !draft.trim()) return;
    const text = draft;
    setDraft("");
    setFeedback(null);

    startTransition(async () => {
      const res = await sendMessageAction({
        conversationId: activeConv.id,
        body: text,
      });
      if (!res.ok) {
        setFeedback(res.error);
        setDraft(text);
      } else if (res.warning) {
        setFeedback(res.warning);
      }
      router.refresh();
    });
  }

  function handleSaveContact(e: React.FormEvent) {
    e.preventDefault();
    if (!activeConv) return;
    startTransition(async () => {
      const res = await updateContactAction({
        contactId: activeConv.contact.id,
        fullName: editName,
        phone: editPhone,
        defaultAddress: editAddress,
        defaultZoneId: editZoneId || null,
        tags: editTags.split(","),
      });
      setFeedback(res.ok ? "Ficha del cliente actualizada." : res.error);
      router.refresh();
    });
  }

  function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!activeConv || !newNote.trim()) return;
    const text = newNote;
    setNewNote("");
    startTransition(async () => {
      await addContactNoteAction({
        contactId: activeConv.contact.id,
        locationId: activeConv.location_id,
        body: text,
      });
      router.refresh();
    });
  }

  function handleCreateChat(e: React.FormEvent) {
    e.preventDefault();
    setNewChatErr(null);
    startTransition(async () => {
      const res = await createContactAndChatAction({
        locationId: newChatLoc || locations[0]?.id || "",
        fullName: newChatName,
        phone: newChatPhone,
        address: newChatAddr,
      });
      if (!res.ok) {
        setNewChatErr(res.error);
        return;
      }
      setNewChatOpen(false);
      setNewChatName("");
      setNewChatPhone("");
      setNewChatAddr("");
      if (res.data?.conversationId) {
        setSelectedId(res.data.conversationId);
        setMobileShowChat(true);
      }
      router.refresh();
    });
  }

  const totalUnread = conversations.reduce((s, c) => s + c.unread_count, 0);

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-extrabold text-ink">Bandeja WhatsApp</h1>
          {totalUnread > 0 && (
            <Badge variant="mango">{totalUnread} sin leer</Badge>
          )}
        </div>
        <Button size="sm" variant="mango" onClick={() => setNewChatOpen(true)}>
          <PlusIcon className="h-4 w-4" />
          Nuevo chat
        </Button>
      </div>

      {conversations.length === 0 ? (
        <EmptyState
          icon={<InboxIcon className="h-6 w-6" />}
          title="No hay conversaciones en esta vista"
          description="Cuando un cliente escriba por WhatsApp aparecerá aquí, o puedes iniciar un chat manualmente."
          action={
            <Button onClick={() => setNewChatOpen(true)}>
              <PlusIcon className="h-4 w-4" />
              Iniciar chat
            </Button>
          }
        />
      ) : (
        <Card className="grid h-[calc(100dvh-14.5rem)] min-h-[480px] overflow-hidden md:h-[calc(100dvh-10.5rem)] md:grid-cols-[320px_minmax(0,1fr)]">
          {/* LISTA DE CONVERSACIONES */}
          <section
            className={`min-h-0 flex-col border-r border-line bg-surface ${
              mobileShowChat ? "hidden md:flex" : "flex"
            }`}
          >
            <div className="shrink-0 space-y-2.5 border-b border-line p-3">
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-3" />
                <Input
                  placeholder="Buscar cliente o teléfono..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ["open", `Abiertas (${openCount})`],
                    ["closed", `Cerradas (${closedCount})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatusFilter(key)}
                    className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-bold whitespace-nowrap transition ${
                      statusFilter === key
                        ? "bg-brand-mid text-white shadow-xs"
                        : "bg-soft-green text-brand hover:bg-soft-green-hover"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 divide-y divide-line overflow-y-auto">
              {filteredConversations.map((conv) => {
                const isSelected = activeConv?.id === conv.id;
                const initials = conv.contact.full_name
                  .split(" ")
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((p) => p[0]?.toUpperCase())
                  .join("");

                const parsedPreview = parsedOrderByConv.get(conv.id);

                return (
                  <div
                    key={conv.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openConversation(conv)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openConversation(conv);
                      }
                    }}
                    className={`flex w-full cursor-pointer items-start gap-3 px-3.5 py-3 text-left transition ${
                      isSelected
                        ? "bg-soft-green/70"
                        : "hover:bg-cream/80"
                    }`}
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-soft-yellow text-xs font-extrabold text-brand-deep">
                      {initials || "WA"}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <p className="truncate text-sm font-bold text-ink">
                            {conv.contact.full_name}
                          </p>
                          <SaleCounterBadge count={conv.contact.orders_count} />
                        </div>
                        <span className="shrink-0 text-[11px] font-medium text-ink-3">
                          {formatTimeAgo(conv.last_message_at)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-ink-2">
                        {parsedPreview
                          ? `🛒 ${parsedPreview.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")} · ${formatCOP(parsedPreview.total)}`
                          : conv.last_message_preview || conv.contact.phone}
                      </p>

                      {/* Fila de estado + control rápido Venta / No venta con 5 min deshacer */}
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                        <SaleControls
                          compact
                          saleStatus={conv.sale_status}
                          saleMarkedAt={conv.sale_marked_at}
                          disabled={isPending}
                          onMarkSold={() => handleMarkSold(conv)}
                          onMarkNotSold={() => handleMarkNotSold(conv)}
                          onUndo={() => handleUndoSale(conv)}
                          onWindowExpired={() => router.refresh()}
                        />
                        <div className="flex items-center gap-1">
                          {isAdmin && (
                            <span className="rounded-full bg-cream px-2 py-0.5 text-[10px] font-bold text-ink-2 border border-line">
                              {conv.location_name.replace(/^Sede\s+/i, "")}
                            </span>
                          )}
                          {conv.unread_count > 0 && (
                            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-mango px-1.5 text-[11px] font-extrabold text-brand-deep">
                              {conv.unread_count}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {filteredConversations.length === 0 && (
                <p className="p-6 text-center text-xs text-ink-3">
                  Sin conversaciones con ese filtro.
                </p>
              )}
            </div>
          </section>

          {/* HILO DE CHAT + FICHA */}
          {activeConv ? (
            <section
              className={`relative flex min-h-0 flex-col bg-cream/60 ${
                mobileShowChat ? "flex" : "hidden md:flex"
              }`}
            >
              {/* Barra superior del chat */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMobileShowChat(false)}
                    aria-label="Volver a la lista"
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-soft-green text-brand md:hidden"
                  >
                    <BackIcon className="h-4 w-4" />
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-extrabold text-ink">
                        {activeConv.contact.full_name}
                      </p>
                      <SaleCounterBadge count={activeConv.contact.orders_count} />
                      <Badge variant="whatsapp" className="hidden text-[10px] sm:inline-flex">
                        {activeConv.channel_connected ? "WhatsApp vivo" : "Modo local"}
                      </Badge>
                    </div>
                    <p className="flex items-center gap-1 text-xs text-ink-3">
                      <PhoneIcon className="h-3 w-3" />
                      <span>{activeConv.contact.phone}</span>
                      <span>· {activeConv.location_name}</span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <SaleControls
                    saleStatus={activeConv.sale_status}
                    saleMarkedAt={activeConv.sale_marked_at}
                    disabled={isPending}
                    onMarkSold={() => handleMarkSold(activeConv)}
                    onMarkNotSold={() => handleMarkNotSold(activeConv)}
                    onUndo={() => handleUndoSale(activeConv)}
                    onWindowExpired={() => router.refresh()}
                  />

                  <Badge
                    variant={activeConv.status === "closed" ? "neutral" : "green"}
                    className="text-[11px]"
                  >
                    {activeConv.status === "closed" ? "Cerrada" : "Abierta"}
                  </Badge>

                  <Button
                    size="xs"
                    variant="mango"
                    onClick={() => setOrderModalOpen(true)}
                  >
                    <BagIcon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Nuevo pedido</span>
                    <span className="sm:hidden">Pedido</span>
                  </Button>

                  <Button
                    size="xs"
                    variant={showProfile ? "primary" : "soft"}
                    onClick={() => {
                      if (!showProfile && activeConv) {
                        syncContactForm(activeConv);
                      }
                      setShowProfile((v) => !v);
                    }}
                  >
                    <UserIcon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Ficha</span>
                  </Button>
                </div>
              </div>

              {/* Resumen automático si llegó un pedido con el formato web de amangocol.com */}
              {activeParsedOrder && (
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line bg-soft-yellow/70 px-3.5 py-2 text-xs">
                  <div className="min-w-0">
                    <span className="font-extrabold text-brand-deep">
                      Pedido web detectado:
                    </span>{" "}
                    <span className="font-semibold text-ink">
                      {activeParsedOrder.items
                        .map(
                          (it) =>
                            `${it.quantity}× ${it.name}${it.notes ? ` (${it.notes})` : ""}`,
                        )
                        .join(" · ")}
                    </span>
                    {activeParsedOrder.neighborhood && (
                      <span className="text-ink-2">
                        {" "}
                        · Domicilio {activeParsedOrder.neighborhood} (
                        {formatCOP(activeParsedOrder.deliveryFee)})
                      </span>
                    )}
                  </div>
                  <Badge variant="solidGreen">
                    Total {formatCOP(activeParsedOrder.total)} ·{" "}
                    {activeParsedOrder.paymentRaw ||
                      PAYMENT_METHOD_LABELS[activeParsedOrder.paymentMethod]}
                  </Badge>
                </div>
              )}

              {/* Cuerpo: mensajes o ficha lateral */}
              <div className="relative flex min-h-0 flex-1 overflow-hidden">
                <div className="flex min-h-0 flex-1 flex-col">
                  <div
                    ref={messagesScrollRef}
                    className="flex-1 space-y-2.5 overflow-y-auto p-4"
                  >
                    {activeMessages.map((m) => {
                      const isOut = m.direction === "out";
                      return (
                        <div
                          key={m.id}
                          className={`flex ${isOut ? "justify-end" : "justify-start"}`}
                        >
                          <div
                            className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm shadow-xs sm:max-w-[75%] ${
                              isOut
                                ? "rounded-br-sm bg-gradient-to-br from-brand-mid to-brand text-white"
                                : "rounded-bl-sm border border-line bg-surface text-ink"
                            }`}
                          >
                            <p className="whitespace-pre-wrap break-words leading-relaxed">
                              {m.body}
                            </p>
                            <div
                              className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] ${
                                isOut ? "text-white/80" : "text-ink-3"
                              }`}
                            >
                              <span>{formatClock(m.created_at)}</span>
                              {isOut && (
                                <span>
                                  ·{" "}
                                  {m.status === "sent"
                                    ? "WhatsApp"
                                    : m.status === "failed"
                                      ? "Error envío"
                                      : "CRM"}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {feedback && (
                    <div className="mx-3 mb-2 shrink-0 rounded-xl bg-soft-yellow px-3 py-2 text-xs font-semibold text-brand-deep">
                      {feedback}
                    </div>
                  )}

                  {/* Botones de respuestas rápidas + autocompletado por palabra corta */}
                  <div className="relative shrink-0 border-t border-line bg-surface">
                    {/* Menú flotante al escribir palabra corta (ej. promos, /datos, chamoy, horario) */}
                    {quickSuggestions.length > 0 && (
                      <div
                        role="listbox"
                        aria-label="Sugerencias de respuestas rápidas"
                        className="absolute right-3 bottom-full left-3 z-20 mb-1.5 max-h-56 overflow-y-auto rounded-2xl border border-brand-mid/25 bg-surface p-1.5 shadow-xl"
                      >
                        <p className="px-2.5 py-1 text-[10px] font-extrabold tracking-wider text-ink-3 uppercase">
                          Respuestas rápidas · Enter o clic para insertar
                        </p>
                        {quickSuggestions.map((qr, idx) => {
                          const active =
                            idx ===
                            Math.min(highlightIdx, quickSuggestions.length - 1);
                          return (
                            <button
                              key={qr.id}
                              type="button"
                              role="option"
                              aria-selected={active}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                insertQuickReply(qr);
                              }}
                              className={`flex w-full cursor-pointer items-start justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition ${
                                active
                                  ? "bg-soft-green text-brand"
                                  : "hover:bg-cream"
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="rounded-full bg-soft-yellow px-2 py-0.5 font-mono text-[10px] font-extrabold text-brand-deep">
                                    /{qr.shortcut}
                                  </span>
                                  <span className="text-xs font-extrabold text-ink">
                                    {qr.title}
                                  </span>
                                </div>
                                <p className="mt-0.5 truncate text-[11px] text-ink-3">
                                  {qr.body.replace(/\s+/g, " ")}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Barra de botones de respuestas rápidas */}
                    {quickReplies.length > 0 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-line/60 bg-cream/60 px-3 py-2">
                        {quickReplies.map((qr) => (
                          <button
                            key={qr.id}
                            type="button"
                            onClick={() => insertQuickReply(qr)}
                            title={`Atajo: /${qr.shortcut} o escribe "${qr.shortcut}"`}
                            className="cursor-pointer rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-bold whitespace-nowrap text-brand transition hover:border-mango hover:bg-soft-yellow hover:text-brand-deep"
                          >
                            {qr.title}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Compositor de mensaje */}
                    <form
                      onSubmit={handleSend}
                      className="flex items-end gap-2 p-3"
                    >
                      <textarea
                        ref={composerRef}
                        rows={draft.includes("\n") ? 4 : 1}
                        placeholder="Escribe un mensaje o palabra corta (ej. promos, datos, horario)..."
                        value={draft}
                        onChange={(e) => {
                          setDraft(e.target.value);
                          setDismissedAtDraft(null);
                          setHighlightIdx(0);
                        }}
                        onKeyDown={(e) => {
                          if (quickSuggestions.length > 0) {
                            if (e.key === "ArrowDown") {
                              e.preventDefault();
                              setHighlightIdx(
                                (i) => (i + 1) % quickSuggestions.length,
                              );
                              return;
                            }
                            if (e.key === "ArrowUp") {
                              e.preventDefault();
                              setHighlightIdx(
                                (i) =>
                                  (i - 1 + quickSuggestions.length) %
                                  quickSuggestions.length,
                              );
                              return;
                            }
                            if (e.key === "Escape") {
                              e.preventDefault();
                              setDismissedAtDraft(draft);
                              return;
                            }
                            if (
                              (e.key === "Tab" ||
                                (e.key === "Enter" && !e.shiftKey)) &&
                              quickSuggestions[
                                Math.min(highlightIdx, quickSuggestions.length - 1)
                              ]
                            ) {
                              e.preventDefault();
                              insertQuickReply(
                                quickSuggestions[
                                  Math.min(
                                    highlightIdx,
                                    quickSuggestions.length - 1,
                                  )
                                ],
                              );
                              return;
                            }
                          }
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            handleSend();
                          }
                        }}
                        className="max-h-40 flex-1 resize-none rounded-2xl border-2 border-soft-green bg-cream/60 px-3.5 py-2 text-sm text-ink placeholder:text-ink-3/70 focus:border-mango focus:bg-surface focus:outline-none"
                      />
                      <Button
                        type="submit"
                        disabled={isPending || !draft.trim()}
                        className="h-10 w-10 shrink-0 p-0"
                        aria-label="Enviar mensaje"
                      >
                        <SendIcon className="h-4 w-4" />
                      </Button>
                    </form>
                  </div>
                </div>

                {/* PANEL FICHA DEL CLIENTE */}
                {showProfile && (
                  <aside className="absolute inset-0 z-10 flex w-full flex-col overflow-y-auto border-l border-line bg-surface p-4 lg:static lg:w-80">
                    <div className="mb-3 flex items-center justify-between">
                      <h2 className="text-sm font-extrabold text-ink">
                        Ficha del cliente
                      </h2>
                      <button
                        type="button"
                        onClick={() => setShowProfile(false)}
                        aria-label="Cerrar ficha"
                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-soft-green text-brand"
                      >
                        <CloseIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl bg-cream p-3 text-center">
                      <div>
                        <p className="text-[11px] font-bold text-ink-3">
                          Pedidos
                        </p>
                        <p className="text-base font-extrabold text-ink">
                          {activeConv.contact.orders_count}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-bold text-ink-3">
                          Comprado
                        </p>
                        <p className="text-base font-extrabold text-brand">
                          {formatCOP(activeConv.contact.total_spent)}
                        </p>
                      </div>
                    </div>

                    <form onSubmit={handleSaveContact} className="space-y-2.5">
                      <div>
                        <FieldLabel>Nombre</FieldLabel>
                        <Input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                        />
                      </div>
                      <div>
                        <FieldLabel>WhatsApp</FieldLabel>
                        <Input
                          value={editPhone}
                          onChange={(e) => setEditPhone(e.target.value)}
                        />
                      </div>
                      <div>
                        <FieldLabel>Dirección habitual</FieldLabel>
                        <Input
                          value={editAddress}
                          onChange={(e) => setEditAddress(e.target.value)}
                          placeholder="Dirección en Barranquilla"
                        />
                      </div>
                      <div>
                        <FieldLabel>Zona habitual</FieldLabel>
                        <Select
                          value={editZoneId}
                          onChange={(e) => setEditZoneId(e.target.value)}
                        >
                          <option value="">Sin definir</option>
                          {contactZones.map((z) => (
                            <option key={z.id} value={z.id}>
                              {z.name} ({formatCOP(z.fee)})
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <FieldLabel>Etiquetas (separadas por coma)</FieldLabel>
                        <Input
                          value={editTags}
                          onChange={(e) => setEditTags(e.target.value)}
                          placeholder="frecuente, nequi, sin-picante"
                        />
                      </div>
                      <Button
                        type="submit"
                        size="sm"
                        disabled={isPending}
                        className="w-full"
                      >
                        Guardar ficha
                      </Button>
                    </form>

                    {/* Notas internas */}
                    <div className="mt-5 border-t border-line pt-4">
                      <h3 className="mb-2 text-xs font-extrabold tracking-wider text-ink-2 uppercase">
                        Notas internas
                      </h3>
                      <form onSubmit={handleAddNote} className="mb-3 flex gap-1.5">
                        <Input
                          placeholder="Agregar nota..."
                          value={newNote}
                          onChange={(e) => setNewNote(e.target.value)}
                          className="text-xs"
                        />
                        <Button
                          type="submit"
                          size="sm"
                          variant="soft"
                          disabled={isPending || !newNote.trim()}
                        >
                          +
                        </Button>
                      </form>
                      <div className="space-y-2">
                        {activeNotes.map((n) => (
                          <div
                            key={n.id}
                            className="rounded-xl bg-soft-yellow/60 p-2.5 text-xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-ink">{n.body}</p>
                              <button
                                type="button"
                                aria-label="Eliminar nota"
                                onClick={() =>
                                  startTransition(async () => {
                                    await deleteContactNoteAction(n.id);
                                    router.refresh();
                                  })
                                }
                                className="cursor-pointer text-ink-3 hover:text-danger"
                              >
                                <TrashIcon className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <p className="mt-1 text-[10px] text-ink-3">
                              {n.author_name} · {formatDateTime(n.created_at)}
                            </p>
                          </div>
                        ))}
                        {activeNotes.length === 0 && (
                          <p className="text-xs text-ink-3">Sin notas todavía.</p>
                        )}
                      </div>
                    </div>

                    {/* Pedidos del cliente */}
                    <div className="mt-5 border-t border-line pt-4">
                      <div className="mb-2 flex items-center justify-between">
                        <h3 className="text-xs font-extrabold tracking-wider text-ink-2 uppercase">
                          Historial de pedidos
                        </h3>
                        <Link
                          href="/pedidos"
                          className="text-[11px] font-bold text-brand hover:underline"
                        >
                          Ver pipeline
                        </Link>
                      </div>
                      <div className="space-y-2">
                        {activeOrders.map((o) => (
                          <div
                            key={o.id}
                            className="rounded-xl border border-line bg-cream/70 p-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-extrabold text-ink">
                                {o.code}
                              </span>
                              <Badge
                                variant={
                                  o.stage_kind === "won"
                                    ? "green"
                                    : o.stage_kind === "lost"
                                      ? "danger"
                                      : "mango"
                                }
                                className="text-[10px]"
                              >
                                {o.stage_name}
                              </Badge>
                            </div>
                            <div className="mt-1 flex items-center justify-between text-[11px] text-ink-2">
                              <span>
                                {PAYMENT_METHOD_LABELS[o.payment_method]} ·{" "}
                                {o.payment_status === "paid"
                                  ? "Pagado"
                                  : "Pendiente"}
                              </span>
                              <span className="font-extrabold text-brand">
                                {formatCOP(o.total)}
                              </span>
                            </div>
                          </div>
                        ))}
                        {activeOrders.length === 0 && (
                          <p className="text-xs text-ink-3">Sin pedidos aún.</p>
                        )}
                      </div>
                    </div>
                  </aside>
                )}
              </div>
            </section>
          ) : (
            <div className="hidden items-center justify-center p-8 text-sm text-ink-3 md:flex">
              Selecciona una conversación
            </div>
          )}
        </Card>
      )}

      {/* Modal crear pedido desde el chat */}
      {activeConv && (
        <OrderCreatorModal
          key={activeConv.id}
          open={orderModalOpen}
          onClose={() => setOrderModalOpen(false)}
          contacts={[activeConv.contact]}
          presetContact={activeConv.contact}
          conversationId={activeConv.id}
          products={products}
          zones={zones}
          onCreated={(ord) => {
            setFeedback(`Pedido ${ord.code} creado y enviado al pipeline.`);
            router.refresh();
          }}
        />
      )}

      {/* Modal nuevo chat manual */}
      {newChatOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-brand-deep/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <Card className="w-full max-w-md p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-extrabold text-ink">
                Nuevo chat / cliente
              </h2>
              <button
                type="button"
                onClick={() => setNewChatOpen(false)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-soft-green text-brand"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateChat} className="space-y-3">
              {isAdmin && locations.length > 1 && (
                <div>
                  <FieldLabel>Sede</FieldLabel>
                  <Select
                    value={newChatLoc}
                    onChange={(e) => setNewChatLoc(e.target.value)}
                  >
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
              <div>
                <FieldLabel>Nombre del cliente</FieldLabel>
                <Input
                  required
                  placeholder="Ej. María Gómez"
                  value={newChatName}
                  onChange={(e) => setNewChatName(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel>WhatsApp</FieldLabel>
                <Input
                  required
                  placeholder="Ej. 3001234567"
                  value={newChatPhone}
                  onChange={(e) => setNewChatPhone(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel>Dirección (opcional)</FieldLabel>
                <Input
                  placeholder="Ej. Cra 51 #76-20"
                  value={newChatAddr}
                  onChange={(e) => setNewChatAddr(e.target.value)}
                />
              </div>
              {newChatErr && (
                <p className="rounded-xl bg-danger-soft px-3 py-2 text-xs font-bold text-danger">
                  {newChatErr}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setNewChatOpen(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending ? "Creando..." : "Abrir chat"}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </>
  );
}
