"use client";

import { useEffect } from "react";

export function getTelegramWebApp(): TelegramWebApp | null {
  if (typeof window === "undefined") return null;
  const webApp = window.Telegram?.WebApp;
  if (!webApp || !webApp.initData) return null;
  return webApp;
}

export function useTelegramBackButton(active: boolean, onBack: () => void): void {
  useEffect(() => {
    const webApp = getTelegramWebApp();
    if (!webApp || !active) return;

    const handler = () => {
      haptic("light");
      onBack();
    };

    webApp.BackButton.onClick(handler);
    webApp.BackButton.show();

    return () => {
      webApp.BackButton.offClick(handler);
      webApp.BackButton.hide();
    };
  }, [active, onBack]);
}

export function openExternal(url: string): void {
  const webApp = getTelegramWebApp();
  if (webApp) {
    const isTelegramUrl = /^https?:\/\/(?:t\.me|telegram\.me)\//i.test(url);
    if (isTelegramUrl && webApp.openTelegramLink) {
      webApp.openTelegramLink(url);
      return;
    }
    if (webApp.openLink) {
      webApp.openLink(url);
      return;
    }
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

export function haptic(
  style: "light" | "medium" | "heavy" | "rigid" | "soft" = "light"
): void {
  try {
    getTelegramWebApp()?.HapticFeedback?.impactOccurred(style);
  } catch {
    // Ignore on unsupported clients
  }
}
