"use client";

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { useLanguage } from "./LanguageProvider";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "hulutera_pwa_dismissed_at";
const DISMISS_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

export function PwaInstallBanner() {
  const { locale } = useLanguage();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Never show inside Telegram Mini App or already-installed PWA standalone mode
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as { standalone?: boolean }).standalone === true;
    const isTelegramWebView = Boolean(
      (window as unknown as { Telegram?: { WebApp?: { initData?: string } } })
        .Telegram?.WebApp?.initData
    );
    if (isStandalone || isTelegramWebView) return;

    try {
      const raw = window.localStorage.getItem(DISMISS_KEY);
      if (raw && Date.now() - Number(raw) < DISMISS_DAYS_MS) return;
    } catch {
      // Ignore storage restrictions
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setVisible(true);
    };
    const onInstalled = () => {
      setVisible(false);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!visible || !deferredPrompt) return null;

  const dismiss = () => {
    setVisible(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors
    }
  };

  const handleInstall = async () => {
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setVisible(false);
        setDeferredPrompt(null);
      }
    } catch {
      dismiss();
    }
  };

  return (
    <aside
      aria-label={locale === "am" ? "ሁሉ ተራ መተግበሪያ ጫን" : "Install HuluTera app"}
      className="ios-pop fixed bottom-[76px] left-3 right-3 z-30 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-line-strong bg-surface/95 p-3 shadow-modal backdrop-blur-md lg:bottom-5 lg:left-5 lg:right-auto"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/icon-192.png"
          alt=""
          width={40}
          height={40}
          aria-hidden="true"
          className="h-10 w-10 shrink-0 rounded-xl object-cover"
        />
        <div className="min-w-0">
          <p className="truncate text-xs font-bold text-ink">
            {locale === "am" ? "ሁሉ ተራን በስልክዎ ላይ ይጫኑ" : "Install HuluTera App"}
          </p>
          <p className="truncate text-[11px] text-ink-2">
            {locale === "am"
              ? "ፈጣን ፍለጋ · ዜሮ ሜጋባይት · ነጻ"
              : "Instant home-screen access · Free"}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => void handleInstall()}
          className="ios-press inline-flex min-h-10 items-center gap-1 rounded-full bg-accent px-3.5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{locale === "am" ? "ጫን" : "Install"}</span>
        </button>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss install banner"
          className="flex h-9 w-9 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
