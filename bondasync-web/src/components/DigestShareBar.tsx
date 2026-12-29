"use client";

import { useState } from "react";
import { Check, Copy, MessageCircle, Send } from "lucide-react";
import { openExternal } from "@/lib/telegram";

interface DigestShareBarProps {
  dealCount: number;
  jobCount: number;
  trendingCount: number;
}

export function DigestShareBar({
  dealCount,
  jobCount,
  trendingCount,
}: DigestShareBarProps) {
  const [copied, setCopied] = useState(false);

  const getUrl = () =>
    typeof window !== "undefined"
      ? `${window.location.origin}/trending`
      : "https://telegram-gebeya.vercel.app/trending";

  const shareText = `🇪🇹 Today's Addis Digest on Telegram Gebeya — ${dealCount} below-market deals, ${trendingCount} trending picks & ${jobCount} live Ethiopian jobs:`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${shareText} ${getUrl()}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() =>
          openExternal(
            `https://t.me/share/url?url=${encodeURIComponent(getUrl())}&text=${encodeURIComponent(shareText)}`
          )
        }
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-accent px-4 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
      >
        <Send className="h-3.5 w-3.5" aria-hidden="true" />
        Share on Telegram
      </button>

      <button
        type="button"
        onClick={() =>
          openExternal(
            `https://wa.me/?text=${encodeURIComponent(`${shareText} ${getUrl()}`)}`
          )
        }
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
      >
        <MessageCircle className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
        WhatsApp
      </button>

      <button
        type="button"
        onClick={() => void handleCopy()}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            Copied
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            Copy digest link
          </>
        )}
      </button>
    </div>
  );
}
