"use client";

import { useEffect, useState } from "react";
import { BellIcon } from "@/components/icons";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function PushToggle({ compact = false }: { compact?: boolean }) {
  const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const [status, setStatus] = useState<
    "unsupported" | "idle" | "subscribed" | "denied" | "busy"
  >(vapidKey ? "idle" : "unsupported");

  useEffect(() => {
    if (!vapidKey) return;
    let cancelled = false;

    async function checkPush() {
      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        if (!cancelled) setStatus("unsupported");
        return;
      }
      if (Notification.permission === "denied") {
        if (!cancelled) setStatus("denied");
        return;
      }
      try {
        const reg = await navigator.serviceWorker.register("/sw.js");
        const sub = await reg.pushManager.getSubscription();
        if (!cancelled) setStatus(sub ? "subscribed" : "idle");
      } catch {
        if (!cancelled) setStatus("unsupported");
      }
    }

    void checkPush();
    return () => {
      cancelled = true;
    };
  }, [vapidKey]);

  async function toggle() {
    if (!vapidKey || status === "busy" || status === "unsupported") return;
    setStatus("busy");

    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      const existing = await reg.pushManager.getSubscription();

      if (existing) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: existing.endpoint }),
        });
        await existing.unsubscribe();
        setStatus("idle");
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus("denied");
        return;
      }

      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });

      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });

      setStatus(res.ok ? "subscribed" : "idle");
    } catch {
      setStatus("idle");
    }
  }

  if (status === "unsupported") return null;

  if (compact) {
    return (
      <button
        type="button"
        onClick={toggle}
        disabled={status === "busy" || status === "denied"}
        title={
          status === "subscribed"
            ? "Alertas activas (clic para desactivar)"
            : status === "denied"
              ? "Notificaciones bloqueadas en el navegador"
              : "Activar notificaciones push"
        }
        aria-label="Notificaciones push"
        className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border transition ${
          status === "subscribed"
            ? "border-brand-mid bg-soft-green text-brand"
            : "border-line bg-surface text-ink-2"
        } disabled:opacity-50`}
      >
        <BellIcon className="h-[18px] w-[18px]" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={status === "busy" || status === "denied"}
      className={`mb-2 flex w-full cursor-pointer items-center justify-center gap-2 rounded-full px-3 py-2 text-xs font-bold transition ${
        status === "subscribed"
          ? "bg-soft-yellow text-brand-deep"
          : "bg-cream text-ink-2 border border-line hover:bg-soft-green hover:text-brand"
      } disabled:opacity-50`}
    >
      <BellIcon className="h-3.5 w-3.5" />
      <span>
        {status === "subscribed"
          ? "Alertas activas"
          : status === "denied"
            ? "Alertas bloqueadas"
            : status === "busy"
              ? "Activando..."
              : "Activar alertas"}
      </span>
    </button>
  );
}
