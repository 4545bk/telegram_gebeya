"use client";

import { useEffect, useState } from "react";
import { Bell, BellRing, Loader2 } from "lucide-react";
import { useCity } from "./CityProvider";
import { useLanguage } from "./LanguageProvider";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function PushBellButton({
  variant = "light",
}: {
  variant?: "light" | "dark";
} = {}) {
  const { locale } = useLanguage();
  const { city } = useCity();
  const [supported, setSupported] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [vapidKey, setVapidKey] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const isTelegramWebView = Boolean(
      (window as unknown as { Telegram?: { WebApp?: { initData?: string } } })
        .Telegram?.WebApp?.initData
    );
    if (
      isTelegramWebView ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window)
    ) {
      return;
    }

    const envKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || null;
    if (!envKey) return;

    setVapidKey(envKey);
    setSupported(true);

    navigator.serviceWorker
      .getRegistration("/sw.js")
      .then((reg) => reg?.pushManager.getSubscription())
      .then((sub) => {
        if (sub) setSubscribed(true);
      })
      .catch(() => undefined);
  }, []);

  if (!supported || !vapidKey) return null;

  const handleToggle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const reg =
        (await navigator.serviceWorker.getRegistration("/sw.js")) ??
        (await navigator.serviceWorker.register("/sw.js"));

      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        const endpoint = existing.endpoint;
        await existing.unsubscribe();
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint }),
        });
        setSubscribed(false);
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== "granted") return;

      const subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });

      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscription: subscription.toJSON(),
          city,
          locale,
        }),
      });
      if (res.ok) {
        setSubscribed(true);
      }
    } catch {
      // Ignore user-cancelled permission or unsupported push errors
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      disabled={busy}
      aria-pressed={subscribed}
      onClick={() => void handleToggle()}
      title={
        subscribed
          ? locale === "am"
            ? "የቅናሽ ማሳወቂያ በርቷል (ለማጥፋት ይጫኑ)"
            : "Deal push alerts active (click to turn off)"
          : locale === "am"
            ? "የቅናሽ ማሳወቂያ አብራ"
            : "Enable instant deal push alerts"
      }
      aria-label={
        subscribed
          ? "Disable deal push notifications"
          : "Enable deal push notifications"
      }
      className={`inline-flex h-10 w-10 items-center justify-center rounded-full border transition-colors sm:h-11 sm:w-11 ${
        variant === "dark"
          ? subscribed
            ? "border-surface bg-surface text-brand shadow-xs"
            : "border-accent-ink/20 bg-accent-ink/10 text-accent-ink hover:border-accent-ink/35 hover:bg-accent-ink/20"
          : subscribed
            ? "border-accent/40 bg-accent-soft text-accent"
            : "border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink"
      }`}
    >
      {busy ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : subscribed ? (
        <BellRing className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Bell className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}
