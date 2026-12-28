"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { logoutAction } from "@/app/actions";
import {
  ContactsIcon,
  HomeIcon,
  InboxIcon,
  LogoutIcon,
  OrdersIcon,
  SettingsIcon,
} from "@/components/icons";
import { LocationSwitcher } from "@/components/location-switcher";
import { PushToggle } from "@/components/push-toggle";
import { Badge } from "@/components/ui";
import type { CurrentUser, Location } from "@/lib/auth";

const MAIN_NAV = [
  { href: "/", label: "Bandeja", icon: InboxIcon },
  { href: "/pedidos", label: "Pedidos", icon: OrdersIcon },
  { href: "/contactos", label: "Contactos", icon: ContactsIcon },
  { href: "/inicio", label: "Inicio", icon: HomeIcon },
] as const;

function isRouteActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function CrmShell({
  user,
  locations,
  activeLocation,
  children,
}: {
  user: CurrentUser;
  locations: Location[];
  activeLocation: Location | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const isAdmin = user.role === "admin";
  const activeSlug = isAdmin ? (activeLocation?.slug ?? "todas") : (user.location?.slug ?? "");

  const sidebarItems = isAdmin
    ? [...MAIN_NAV, { href: "/ajustes", label: "Ajustes", icon: SettingsIcon }]
    : [...MAIN_NAV];

  const initials = user.fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  return (
    <div className="min-h-dvh bg-cream text-ink">
      {/* Barra lateral fija en escritorio */}
      <aside className="hidden md:fixed md:inset-y-0 md:left-0 md:z-20 md:flex md:w-64 md:flex-col md:border-r md:border-line md:bg-surface">
        <div className="flex items-center gap-2.5 border-b border-line px-5 py-4">
          <Link href="/" className="flex items-center gap-2">
            <Image
              src="/logo-amango.png"
              alt="Amango"
              width={118}
              height={30}
              priority
              className="h-7 w-auto"
            />
          </Link>
          <span className="font-brand rounded-full bg-soft-yellow px-2 py-0.5 text-[11px] font-bold text-brand-deep">
            CRM
          </span>
        </div>

        {/* Filtro o indicador de sede */}
        <div className="border-b border-line px-4 py-3.5">
          <p className="mb-2 text-[11px] font-extrabold tracking-wider text-ink-3 uppercase">
            {isAdmin ? "Filtrar por sede" : "Tu sede"}
          </p>
          <LocationSwitcher
            role={user.role}
            locations={locations}
            activeSlug={activeSlug}
          />
        </div>

        {/* Navegación principal */}
        <nav aria-label="Navegación principal" className="flex-1 space-y-1 p-3">
          {sidebarItems.map((item) => {
            const active = isRouteActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  active
                    ? "bg-gradient-to-r from-brand-mid to-brand text-white shadow-[var(--shadow-btn)]"
                    : "text-ink-2 hover:bg-soft-green hover:text-brand"
                }`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Usuario y cierre de sesión */}
        <div className="border-t border-line p-3.5">
          <div className="mb-2.5 flex items-center gap-2.5 rounded-xl bg-cream px-3 py-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-mango text-xs font-extrabold text-brand-deep">
              {initials || "AM"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-ink">{user.fullName}</p>
              <div className="mt-0.5 flex items-center gap-1.5">
                <Badge variant={isAdmin ? "mango" : "green"} className="px-2 py-0 text-[10px]">
                  {isAdmin ? "Dueños" : "Sede"}
                </Badge>
              </div>
            </div>
          </div>

          <PushToggle />

          <form action={logoutAction}>
            <button
              type="submit"
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-soft-green px-3 py-2 text-xs font-bold text-brand transition hover:bg-soft-green-hover"
            >
              <LogoutIcon className="h-4 w-4" />
              <span>Cerrar sesión</span>
            </button>
          </form>
        </div>
      </aside>

      {/* Cabecera móvil */}
      <header className="sticky top-0 z-20 border-b border-line bg-cream/90 backdrop-blur-md md:hidden">
        <div className="flex h-14 items-center justify-between gap-2 px-4">
          <Link href="/" className="flex items-center gap-1.5">
            <Image
              src="/logo-amango.png"
              alt="Amango"
              width={102}
              height={26}
              priority
              className="h-6 w-auto"
            />
          </Link>

          <div className="flex items-center gap-2">
            {!isAdmin && (
              <LocationSwitcher
                role={user.role}
                locations={locations}
                activeSlug={activeSlug}
                compact
              />
            )}

            <PushToggle compact />

            {isAdmin && (
              <Link
                href="/ajustes"
                aria-label="Ajustes"
                className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                  isRouteActive(pathname, "/ajustes")
                    ? "bg-brand-mid text-white"
                    : "bg-soft-green text-brand"
                }`}
              >
                <SettingsIcon className="h-[18px] w-[18px]" />
              </Link>
            )}

            <PushToggle />

          <form action={logoutAction}>
              <button
                type="submit"
                aria-label="Cerrar sesión"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-surface text-ink-2 shadow-xs border border-line"
              >
                <LogoutIcon className="h-[18px] w-[18px]" />
              </button>
            </form>
          </div>
        </div>

        {/* Barra de píldoras por sede solo para los dueños en celular */}
        {isAdmin && (
          <div className="border-t border-line bg-surface/80 px-4 py-2">
            <LocationSwitcher
              role={user.role}
              locations={locations}
              activeSlug={activeSlug}
              compact
            />
          </div>
        )}
      </header>

      {/* Contenido principal */}
      <main className="mx-auto max-w-6xl px-4 py-5 pb-24 md:pl-[calc(16rem+2rem)] md:pr-8 md:py-7 md:pb-8">
        {children}
      </main>

      {/* Navegación inferior en celular */}
      <nav
        aria-label="Navegación móvil"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="grid grid-cols-4">
          {MAIN_NAV.map((item) => {
            const active = isRouteActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-bold transition ${
                  active ? "text-brand" : "text-ink-3"
                }`}
              >
                <span
                  className={`flex h-7 w-12 items-center justify-center rounded-full transition ${
                    active ? "bg-soft-green text-brand" : ""
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
