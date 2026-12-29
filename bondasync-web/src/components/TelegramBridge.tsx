"use client";

import { useRouter } from "next/navigation";
import Script from "next/script";
import { useCallback, useEffect } from "react";
import { getTelegramWebApp } from "@/lib/telegram";

function applyTelegramTheme(webApp: TelegramWebApp): void {
  const root = document.documentElement;
  root.classList.add("tg");
  if (webApp.colorScheme === "dark") {
    root.classList.add("dark");
    root.classList.remove("light");
  } else {
    root.classList.add("light");
    root.classList.remove("dark");
  }
}

export function resolveTelegramStartParam(raw: string | undefined): string | null {
  if (!raw) return null;
  const param = raw.trim();
  if (!param) return null;

  if (param.startsWith("shop_")) {
    const handle = param.slice(5).toLowerCase();
    if (/^[a-z0-9_]{3,64}$/.test(handle)) {
      return `/s/${encodeURIComponent(handle)}`;
    }
  }

  if (param.startsWith("p_")) {
    const body = param.slice(2);
    const lastUnderscore = body.lastIndexOf("_");
    if (lastUnderscore > 2) {
      const handle = body.slice(0, lastUnderscore).toLowerCase();
      const msgId = body.slice(lastUnderscore + 1);
      if (/^[a-z0-9_]{3,64}$/.test(handle) && /^\d+$/.test(msgId)) {
        return `/p/${encodeURIComponent(handle)}/${msgId}`;
      }
    }
  }

  if (param.startsWith("cat_")) {
    const cat = param.slice(4).toLowerCase();
    if (/^[a-z]{2,24}$/.test(cat)) {
      return `/?category=${encodeURIComponent(cat)}`;
    }
  }

  return null;
}

export function TelegramBridge() {
  const router = useRouter();

  const init = useCallback(() => {
    const webApp = getTelegramWebApp();
    if (!webApp) return;

    applyTelegramTheme(webApp);
    webApp.ready();
    webApp.expand();
    webApp.setHeaderColor?.("secondary_bg_color");

    // Handle Telegram Mini App deep-link (?startapp=shop_binabonda / p_binabonda_123 / cat_phones)
    const startParam = webApp.initDataUnsafe?.start_param;
    const targetPath = resolveTelegramStartParam(startParam);
    if (targetPath && typeof window !== "undefined") {
      const sessionKey = `tg_startapp_${startParam}`;
      try {
        if (!window.sessionStorage.getItem(sessionKey)) {
          window.sessionStorage.setItem(sessionKey, "1");
          if (window.location.pathname + window.location.search !== targetPath) {
            router.push(targetPath);
          }
        }
      } catch {
        // Ignore sessionStorage errors
      }
    }
  }, [router]);

  useEffect(() => {
    const webApp = getTelegramWebApp();
    if (!webApp) return;

    const handleThemeChange = () => {
      applyTelegramTheme(webApp);
    };

    init();
    webApp.onEvent("themeChanged", handleThemeChange);
    return () => {
      webApp.offEvent("themeChanged", handleThemeChange);
    };
  }, [init]);

  return (
    <Script
      src="https://telegram.org/js/telegram-web-app.js"
      strategy="afterInteractive"
      onReady={init}
    />
  );
}
