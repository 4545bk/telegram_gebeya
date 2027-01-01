"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { haptic, openExternal, useTelegramBackButton } from "@/lib/telegram";
import { trackEvent } from "@/lib/track-client";
import { useLanguage } from "./LanguageProvider";

interface ShopMobileActionBarProps {
  channel: string;
}

export function ShopMobileActionBar({ channel }: ShopMobileActionBarProps) {
  const router = useRouter();
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);

  const handleBack = useCallback(() => {
    router.push("/");
  }, [router]);

  useTelegramBackButton(true, handleBack);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      haptic("light");
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-4 pb-[calc(0.75rem+var(--safe-bottom))] pt-3 backdrop-blur-md md:hidden">
      <div className="flex items-center gap-2.5">
        <a
          href={`https://t.me/${channel}`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            e.preventDefault();
            trackEvent({ type: "telegram_click", channel });
            openExternal(`https://t.me/${channel}`);
          }}
          className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
        >
          {t("openOnTelegram")}
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </a>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface-2 px-4 text-sm font-semibold text-ink transition-colors hover:border-line-strong"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-accent" aria-hidden="true" />
              {t("linkCopied")}
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" aria-hidden="true" />
              {t("copyLink")}
            </>
          )}
        </button>
      </div>
      <span className="sr-only" aria-live="polite">
        {copied ? "Storefront link copied to clipboard." : ""}
      </span>
    </div>
  );
}
