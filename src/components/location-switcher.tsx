"use client";

import { useTransition } from "react";
import { selectLocationAction } from "@/app/actions";
import { PinIcon } from "@/components/icons";
import type { Location, Role } from "@/lib/auth";

export function LocationSwitcher({
  role,
  locations,
  activeSlug,
  compact = false,
}: {
  role: Role;
  locations: Location[];
  activeSlug: string;
  compact?: boolean;
}) {
  const [isPending, startTransition] = useTransition();

  if (role !== "admin") {
    const sede = locations[0];
    return (
      <div
        className={`inline-flex items-center gap-1.5 rounded-full bg-soft-green font-bold text-brand ${
          compact ? "px-2.5 py-1 text-xs" : "w-full px-3 py-2 text-xs"
        }`}
      >
        <PinIcon className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{sede ? sede.name : "Sin sede"}</span>
      </div>
    );
  }

  const options = [
    { slug: "todas", label: "Todas" },
    ...locations.map((loc) => ({
      slug: loc.slug,
      label: loc.name.replace(/^Sede\s+/i, ""),
    })),
  ];

  function handleSelect(slug: string) {
    if (slug === activeSlug) return;
    startTransition(async () => {
      await selectLocationAction(slug);
    });
  }

  return (
    <div
      role="group"
      aria-label="Filtrar por sede"
      className={`flex items-center gap-1.5 ${
        compact ? "overflow-x-auto" : "flex-wrap"
      }`}
    >
      {options.map((opt) => {
        const active = opt.slug === activeSlug;
        return (
          <button
            key={opt.slug}
            type="button"
            disabled={isPending}
            aria-pressed={active}
            onClick={() => handleSelect(opt.slug)}
            className={`cursor-pointer rounded-full font-bold whitespace-nowrap transition ${
              compact ? "px-3 py-1.5 text-xs" : "px-3 py-1.5 text-xs"
            } ${
              active
                ? "bg-brand-mid text-white shadow-[0_4px_12px_rgb(4_108_50/0.22)]"
                : "bg-soft-green text-brand hover:bg-soft-green-hover"
            } ${isPending ? "opacity-70" : ""}`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
