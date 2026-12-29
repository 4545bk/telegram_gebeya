"use client";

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

export function TelegramBridge() {
  const init = useCallback(() => {
    const webApp = getTelegramWebApp();
    if (!webApp) return;

    applyTelegramTheme(webApp);
    webApp.ready();
    webApp.expand();
    webApp.setHeaderColor?.("secondary_bg_color");
  }, []);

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
