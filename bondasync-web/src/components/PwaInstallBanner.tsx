"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { HuluTeraLogo } from "./HuluTeraLogo";
import { useLanguage } from "./LanguageProvider";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "hulutera_pwa_dismissed_at";
const DISMISS_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

export function PwaInstallBanner() {
  const { locale } = useLanguage();
  const isAm = locale === "am";
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [iosTip, setIosTip] = useState(false);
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

    // Silently register /sw.js for fast offline static asset caching & PWA eligibility
    if (
      !isTelegramWebView &&
      "serviceWorker" in navigator &&
      window.location.protocol === "https:"
    ) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Ignore registration errors in restricted browsers
      });
    }

    if (isStandalone || isTelegramWebView) return;

    try {
      const raw = window.localStorage.getItem(DISMISS_KEY);
      if (raw && Date.now() - Number(raw) < DISMISS_DAYS_MS) return;
    } catch {
      // Ignore storage restrictions
    }

    // Android / Chromium native install prompt
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setIosTip(false);
      setVisible(true);
    };
    const onInstalled = () => {
      setVisible(false);
      setDeferredPrompt(null);
      setIosTip(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);

    // iOS Safari fallback (beforeinstallprompt is not supported on iOS)
    const ua = window.navigator.userAgent || "";
    const isIos = /iPad|iPhone|iPod/i.test(ua);
    const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
    let iosTimer: ReturnType<typeof setTimeout> | null = null;
    if (isIos && isSafari) {
      iosTimer = setTimeout(() => {
        setIosTip(true);
        setVisible(true);
      }, 4500);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      if (iosTimer) clearTimeout(iosTimer);
    };
  }, []);

  if (!visible || (!deferredPrompt && !iosTip)) return null;

  const dismiss = () => {
    setVisible(false);
    setIosTip(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors
    }
  };

  const handleInstall = async () => {
    if (!deferredPrompt) return;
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
      aria-label={isAm ? "ሁሉ ተራ መተግበሪያ ጫን" : "Install HuluTera app"}
      className="ios-pop fixed bottom-[76px] left-3 right-3 z-30 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-line-strong bg-surface/95 p-3 shadow-modal backdrop-blur-md lg:bottom-5 lg:left-5 lg:right-auto"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <HuluTeraLogo variant="badge" className="h-10 w-10 shrink-0" />
        <div className="min-w-0">
          <p className="truncate text-xs font-bold text-ink">
            {isAm ? "ሁሉ ተራን በስልክዎ ላይ ይጫኑ" : "Install HuluTera App"}
          </p>
          {iosTip ? (
            <p className="mt-0.5 flex items-center gap-1 text-[11px] leading-snug text-ink-2">
              <Share className="h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
              <span className="truncate">
                {isAm
                  ? "Share → Add to Home Screen ይጫኑ"
                  : "Tap Share → Add to Home Screen"}
              </span>
            </p>
          ) : (
            <p className="truncate text-[11px] text-ink-2">
              {isAm
                ? "ፈጣን ፍለጋ · ዜሮ ሜጋባይት · ነጻ"
                : "Instant home-screen access · Free"}
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {deferredPrompt && (
          <button
            type="button"
            onClick={() => void handleInstall()}
            className="ios-press inline-flex min-h-10 items-center gap-1 rounded-full bg-accent px-3.5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isAm ? "ጫን" : "Install"}</span>
          </button>
        )}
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
