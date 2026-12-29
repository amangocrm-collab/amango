"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  addContactNoteAction,
  createContactAndChatAction,
  deleteContactNoteAction,
  updateContactAction,
} from "@/app/crm-actions";
import {
  BagIcon,
  CloseIcon,
  ContactsIcon,
  InboxIcon,
  PhoneIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
} from "@/components/icons";
import {
  OrderCreatorModal,
  type CatalogProduct,
  type ZoneOption,
} from "@/components/order-creator-modal";
import { SaleCounterBadge } from "@/components/sale-controls";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Input,
  PageHeader,
  Select,
} from "@/components/ui";
import type { Location } from "@/lib/auth";
import { formatCOP, formatDateTime, formatTimeAgo } from "@/lib/format";

export type ContactRow = {
  id: string;
  location_id: string;
  location_name: string;
  full_name: string;
  phone: string;
  tags: string[];
  default_address: string | null;
  default_zone_id: string | null;
  last_message_at: string | null;
  orders_count: number;
  total_spent: number;
  conversation_id: string | null;
};

export type ContactNoteItem = {
  id: string;
  contact_id: string;
  body: string;
  author_name: string;
  created_at: string;
};

export type ContactOrderItem = {
  id: string;
  code: string;
  contact_id: string;
  stage_name: string;
  stage_kind: "open" | "won" | "lost";
  total: number;
  created_at: string;
};

export function ContactsView({
  contacts,
  notes,
  orders,
  products,
  zones,
  locations,
  isAdmin,
  scopeLabel,
}: {
  contacts: ContactRow[];
  notes: ContactNoteItem[];
  orders: ContactOrderItem[];
  products: CatalogProduct[];
  zones: ZoneOption[];
  locations: Location[];
  isAdmin: boolean;
  scopeLabel: string;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  // Form edición
  const selected = useMemo(
    () => contacts.find((c) => c.id === selectedId) ?? null,
    [contacts, selectedId],
  );
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editAddr, setEditAddr] = useState("");
  const [editZone, setEditZone] = useState("");
  const [editTags, setEditTags] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  // Nuevo cliente
  const [newLoc, setNewLoc] = useState(locations[0]?.id ?? "");
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newAddr, setNewAddr] = useState("");
  const [newErr, setNewErr] = useState<string | null>(null);

  const allTags = useMemo(() => {
    const s = new Set<string>();
    for (const c of contacts) c.tags.forEach((t) => s.add(t));
    return Array.from(s).sort();
  }, [contacts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (tagFilter !== "all" && !c.tags.includes(tagFilter)) return false;
      if (!q) return true;
      return (
        c.full_name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.default_address ?? "").toLowerCase().includes(q)
      );
    });
  }, [contacts, search, tagFilter]);

  function openContact(c: ContactRow) {
    setSelectedId(c.id);
    setEditName(c.full_name);
    setEditPhone(c.phone);
    setEditAddr(c.default_address ?? "");
    setEditZone(c.default_zone_id ?? "");
    setEditTags(c.tags.join(", "));
    setNotice(null);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    startTransition(async () => {
      const res = await updateContactAction({
        contactId: selected.id,
        fullName: editName,
        phone: editPhone,
        defaultAddress: editAddr,
        defaultZoneId: editZone || null,
        tags: editTags.split(","),
      });
      setNotice(res.ok ? "Contacto guardado." : res.error);
      router.refresh();
    });
  }

  function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !noteDraft.trim()) return;
    const text = noteDraft;
    setNoteDraft("");
    startTransition(async () => {
      await addContactNoteAction({
        contactId: selected.id,
        locationId: selected.location_id,
        body: text,
      });
      router.refresh();
    });
  }

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setNewErr(null);
    startTransition(async () => {
      const res = await createContactAndChatAction({
        locationId: newLoc || locations[0]?.id || "",
        fullName: newName,
        phone: newPhone,
        address: newAddr,
      });
      if (!res.ok) {
        setNewErr(res.error);
        return;
      }
      setNewOpen(false);
      setNewName("");
      setNewPhone("");
      setNewAddr("");
      router.refresh();
    });
  }

  const selectedNotes = selected
    ? notes.filter((n) => n.contact_id === selected.id)
    : [];
  const selectedOrders = selected
    ? orders.filter((o) => o.contact_id === selected.id)
    : [];
  const selectedZones = selected
    ? zones.filter((z) => z.is_active && z.location_id === selected.location_id)
    : [];

  return (
    <div>
      <PageHeader
        title="Contactos"
        subtitle={`${contacts.length} clientes registrados por WhatsApp.`}
        badge={<Badge variant="green">{scopeLabel}</Badge>}
        action={
          <Button size="sm" variant="mango" onClick={() => setNewOpen(true)}>
            <PlusIcon className="h-4 w-4" />
            Nuevo cliente
          </Button>
        }
      />

      {/* Buscador y filtros */}
      <div className="mb-4 space-y-2.5">
        <div className="relative max-w-md">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-3" />
          <Input
            placeholder="Buscar por nombre, teléfono o dirección..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>

        {allTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setTagFilter("all")}
              className={`cursor-pointer rounded-full px-3 py-1 text-xs font-bold transition ${
                tagFilter === "all"
                  ? "bg-brand-mid text-white"
                  : "bg-soft-green text-brand"
              }`}
            >
              Todos
            </button>
            {allTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setTagFilter(tag)}
                className={`cursor-pointer rounded-full px-3 py-1 text-xs font-bold transition ${
                  tagFilter === tag
                    ? "bg-brand-mid text-white"
                    : "bg-soft-green text-brand hover:bg-soft-green-hover"
                }`}
              >
                #{tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<ContactsIcon className="h-6 w-6" />}
          title="No hay clientes que coincidan"
          description="Prueba cambiando la búsqueda o registra un nuevo cliente."
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c) => (
            <Card
              key={c.id}
              onClick={() => openContact(c)}
              className="cursor-pointer p-4 transition hover:-translate-y-0.5 hover:border-mango/60"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-sm font-extrabold text-ink">
                      {c.full_name}
                    </p>
                    <SaleCounterBadge count={c.orders_count} />
                  </div>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-2">
                    <PhoneIcon className="h-3 w-3 text-brand" />
                    {c.phone}
                  </p>
                </div>
                {isAdmin && (
                  <Badge variant="neutral" className="text-[10px]">
                    {c.location_name.replace(/^Sede\s+/i, "")}
                  </Badge>
                )}
              </div>

              {c.default_address && (
                <p className="mt-2 flex items-center gap-1 truncate text-xs text-ink-3">
                  <PinIcon className="h-3 w-3 shrink-0" />
                  <span className="truncate">{c.default_address}</span>
                </p>
              )}

              {c.tags.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1">
                  {c.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded-full bg-soft-yellow px-2 py-0.5 text-[10px] font-bold text-brand-deep"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              )}

              <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-xs">
                <span className="text-ink-3">
                  {c.orders_count} entreg. · {formatTimeAgo(c.last_message_at)}
                </span>
                <span className="font-extrabold text-brand">
                  {formatCOP(c.total_spent)}
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Drawer de detalle */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-brand-deep/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex h-full w-full max-w-md flex-col overflow-y-auto bg-surface p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-ink">
                  {selected.full_name}
                </h2>
                <p className="text-xs text-ink-3">{selected.location_name}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-soft-green text-brand"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-4 flex gap-2">
              {selected.conversation_id && (
                <Link
                  href={`/?chat=${selected.conversation_id}`}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-soft-green px-3 py-2 text-xs font-bold text-brand hover:bg-soft-green-hover"
                >
                  <InboxIcon className="h-3.5 w-3.5" />
                  Abrir chat
                </Link>
              )}
              <Button
                size="sm"
                variant="mango"
                className="flex-1"
                onClick={() => setOrderModalOpen(true)}
              >
                <BagIcon className="h-3.5 w-3.5" />
                Nuevo pedido
              </Button>
            </div>

            {notice && (
              <p className="mb-3 rounded-xl bg-soft-yellow px-3 py-2 text-xs font-bold text-brand-deep">
                {notice}
              </p>
            )}

            <form onSubmit={handleSave} className="space-y-3">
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
                <FieldLabel>Dirección</FieldLabel>
                <Input
                  value={editAddr}
                  onChange={(e) => setEditAddr(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel>Zona de domicilio</FieldLabel>
                <Select
                  value={editZone}
                  onChange={(e) => setEditZone(e.target.value)}
                >
                  <option value="">Sin definir</option>
                  {selectedZones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name} ({formatCOP(z.fee)})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <FieldLabel>Etiquetas (coma)</FieldLabel>
                <Input
                  value={editTags}
                  onChange={(e) => setEditTags(e.target.value)}
                />
              </div>
              <Button type="submit" size="sm" disabled={isPending} className="w-full">
                Guardar cambios
              </Button>
            </form>

            <div className="mt-5 border-t border-line pt-4">
              <h3 className="mb-2 text-xs font-extrabold tracking-wider text-ink-2 uppercase">
                Notas internas
              </h3>
              <form onSubmit={handleAddNote} className="mb-3 flex gap-1.5">
                <Input
                  placeholder="Agregar nota..."
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                />
                <Button size="sm" variant="soft" type="submit" disabled={isPending}>
                  +
                </Button>
              </form>
              <div className="space-y-2">
                {selectedNotes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-xl bg-soft-yellow/60 p-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-ink">{n.body}</p>
                      <button
                        type="button"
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
                {selectedNotes.length === 0 && (
                  <p className="text-xs text-ink-3">Sin notas.</p>
                )}
              </div>
            </div>

            <div className="mt-5 border-t border-line pt-4">
              <h3 className="mb-2 text-xs font-extrabold tracking-wider text-ink-2 uppercase">
                Pedidos ({selectedOrders.length})
              </h3>
              <div className="space-y-2">
                {selectedOrders.map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center justify-between rounded-xl bg-cream px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-extrabold text-ink">{o.code}</span>
                      <span className="ml-2 text-ink-3">
                        {formatDateTime(o.created_at)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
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
                      <span className="font-extrabold text-brand">
                        {formatCOP(o.total)}
                      </span>
                    </div>
                  </div>
                ))}
                {selectedOrders.length === 0 && (
                  <p className="text-xs text-ink-3">Sin pedidos aún.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {selected && (
        <OrderCreatorModal
          key={selected.id}
          open={orderModalOpen}
          onClose={() => setOrderModalOpen(false)}
          contacts={[selected]}
          presetContact={selected}
          conversationId={selected.conversation_id}
          products={products}
          zones={zones}
          onCreated={() => router.refresh()}
        />
      )}

      {newOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-brand-deep/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <Card className="w-full max-w-md p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-extrabold text-ink">Nuevo cliente</h2>
              <button
                type="button"
                onClick={() => setNewOpen(false)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-soft-green text-brand"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              {isAdmin && locations.length > 1 && (
                <div>
                  <FieldLabel>Sede</FieldLabel>
                  <Select
                    value={newLoc}
                    onChange={(e) => setNewLoc(e.target.value)}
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
                <FieldLabel>Nombre</FieldLabel>
                <Input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ej. Carlos Pardo"
                />
              </div>
              <div>
                <FieldLabel>WhatsApp</FieldLabel>
                <Input
                  required
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="Ej. 3001234567"
                />
              </div>
              <div>
                <FieldLabel>Dirección</FieldLabel>
                <Input
                  value={newAddr}
                  onChange={(e) => setNewAddr(e.target.value)}
                  placeholder="Dirección habitual"
                />
              </div>
              {newErr && (
                <p className="rounded-xl bg-danger-soft px-3 py-2 text-xs font-bold text-danger">
                  {newErr}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setNewOpen(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={isPending}>
                  Guardar cliente
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
