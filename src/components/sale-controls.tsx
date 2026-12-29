"use client";

import { useEffect, useState } from "react";
import { CheckIcon, CloseIcon } from "@/components/icons";
import { formatCOP } from "@/lib/format";

const UNDO_WINDOW_SEC = 5 * 60; // 5 minutos

function getRemainingSeconds(saleMarkedAt: string | null, nowMs: number): number {
  if (!saleMarkedAt) return 0;
  const elapsedSec = Math.floor((nowMs - new Date(saleMarkedAt).getTime()) / 1000);
  return Math.max(0, UNDO_WINDOW_SEC - elapsedSec);
}

function formatCountdown(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function SaleCounterBadge({ count }: { count: number }) {
  return (
    <span
      title={`${count} venta(s) realizada(s)`}
      className={`inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-extrabold ${
        count > 0
          ? "bg-brand-mid text-white shadow-xs"
          : "bg-cream text-ink-3 border border-line"
      }`}
    >
      {count}
    </span>
  );
}

export function SaleControls({
  saleStatus,
  saleMarkedAt,
  detectedTotal,
  disabled,
  compact = false,
  onMarkSold,
  onMarkNotSold,
  onUndo,
}: {
  saleStatus: "pending" | "sold" | "not_sold";
  saleMarkedAt: string | null;
  detectedTotal?: number | null;
  disabled?: boolean;
  compact?: boolean;
  onMarkSold: () => void;
  onMarkNotSold: () => void;
  onUndo: () => void;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  const remaining =
    saleStatus === "sold" ? getRemainingSeconds(saleMarkedAt, nowMs) : 0;

  useEffect(() => {
    if (saleStatus !== "sold" || !saleMarkedAt) return;
    const initRem = getRemainingSeconds(saleMarkedAt, Date.now());
    if (initRem <= 0) return;

    const timer = window.setInterval(() => {
      const nextNow = Date.now();
      setNowMs(nextNow);
      if (getRemainingSeconds(saleMarkedAt, nextNow) <= 0) {
        window.clearInterval(timer);
        // Al cerrarse los 5 minutos, disparar el envío automático a Meta CAPI
        void fetch("/api/meta/sync", { method: "POST" }).catch(() => {});
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [saleStatus, saleMarkedAt]);

  if (saleStatus === "sold") {
    return (
      <div
        className="flex flex-wrap items-center gap-1"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="inline-flex items-center gap-1 rounded-full bg-brand-mid px-2 py-0.5 text-[10px] font-extrabold text-white">
          <CheckIcon className="h-3 w-3" />
          {remaining > 0 ? "Venta" : "Venta cerrada"}
        </span>
        {remaining > 0 && (
          <button
            type="button"
            disabled={disabled}
            onClick={(e) => {
              e.stopPropagation();
              onUndo();
            }}
            className="cursor-pointer rounded-full bg-soft-yellow px-2 py-0.5 text-[10px] font-extrabold text-brand-deep transition hover:bg-mango disabled:opacity-50"
            title="Tienes 5 minutos para deshacer si te equivocaste"
          >
            Deshacer ({formatCountdown(remaining)})
          </button>
        )}
      </div>
    );
  }

  if (saleStatus === "not_sold") {
    return (
      <div
        className="flex items-center gap-1"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="inline-flex items-center gap-1 rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger">
          <CloseIcon className="h-2.5 w-2.5" />
          No venta
        </span>
        <button
          type="button"
          disabled={disabled}
          onClick={(e) => {
            e.stopPropagation();
            onUndo();
          }}
          className="cursor-pointer rounded-full bg-cream px-2 py-0.5 text-[10px] font-bold text-ink-2 border border-line hover:bg-soft-green hover:text-brand disabled:opacity-50"
        >
          Cambiar
        </button>
      </div>
    );
  }

  // Estado pendiente: botones rápidos Venta / No venta
  return (
    <div
      className="flex items-center gap-1"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          onMarkSold();
        }}
        className={`inline-flex cursor-pointer items-center gap-1 rounded-full bg-soft-green font-extrabold text-brand transition hover:bg-brand-mid hover:text-white disabled:opacity-50 ${
          compact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-1 text-[11px]"
        }`}
        title={
          detectedTotal
            ? `Confirmar venta de ${formatCOP(detectedTotal)}`
            : "Marcar venta realizada (+1)"
        }
      >
        <CheckIcon className="h-3 w-3" />
        <span>
          Venta
          {!compact && detectedTotal ? ` · ${formatCOP(detectedTotal)}` : ""}
        </span>
      </button>

      <button
        type="button"
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          onMarkNotSold();
        }}
        className={`inline-flex cursor-pointer items-center gap-0.5 rounded-full bg-cream font-bold text-ink-3 border border-line transition hover:border-danger/30 hover:bg-danger-soft hover:text-danger disabled:opacity-50 ${
          compact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-1 text-[11px]"
        }`}
        title="Marcar que no compró"
      >
        <CloseIcon className="h-2.5 w-2.5" />
        <span>No</span>
      </button>
    </div>
  );
}
