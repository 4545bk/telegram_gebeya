"use client";

import { useState } from "react";
import { Check, Copy, Send, Share2 } from "lucide-react";

interface MerchantBioShareKitProps {
  channel: string;
}

export function MerchantBioShareKit({ channel }: MerchantBioShareKitProps) {
  const [copiedKey, setCopiedKey] = useState<"en" | "am" | "url" | "tiktok" | null>(null);
  const storefrontUrl = `https://www.hulutera.com/s/${encodeURIComponent(channel)}`;
  const tiktokBioUrl = `${storefrontUrl}?utm_source=tiktok&utm_medium=bio&utm_campaign=${encodeURIComponent(channel)}`;

  const enBio = `🔎 Browse all our items by ETB price & live stock: ${storefrontUrl}`;
  const amBio = `🔎 ሁሉንም እቃዎቻችንን በዋጋ እና በምድብ ይፈልጉ: ${storefrontUrl}`;
  const telegramShareUrl = `https://t.me/share/url?url=${encodeURIComponent(
    storefrontUrl
  )}&text=${encodeURIComponent(
    `🛍️ Browse @${channel}'s full searchable catalog with live ETB prices on HuluTera!`
  )}`;

  const copyText = async (key: "en" | "am" | "url" | "tiktok", value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setCopiedKey(null);
    }
  };

  return (
    <section
      aria-label="Promote your HuluTera storefront"
      className="mt-4 flex flex-col justify-between gap-3 rounded-2xl border border-line bg-surface p-4 lg:flex-row lg:items-center"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
          <Share2 className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          <span>Grow Your Channel Bio &amp; Get Free Buyers</span>
        </div>
        <p className="mt-0.5 text-xs text-ink-2">
          Paste your searchable storefront link in your Telegram bio or pin it so
          subscribers can filter your products by price:{" "}
          <button
            type="button"
            onClick={() => void copyText("url", storefrontUrl)}
            className="font-mono font-semibold text-accent hover:underline"
          >
            {copiedKey === "url" ? "Copied link!" : storefrontUrl}
          </button>
        </p>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void copyText("en", enBio)}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
        >
          {copiedKey === "en" ? (
            <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          ) : (
            <Copy className="h-3.5 w-3.5 text-ink-2" aria-hidden="true" />
          )}
          <span>{copiedKey === "en" ? "Copied EN Bio" : "Copy EN Bio"}</span>
        </button>

        <button
          type="button"
          lang="am"
          onClick={() => void copyText("am", amBio)}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
        >
          {copiedKey === "am" ? (
            <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          ) : (
            <Copy className="h-3.5 w-3.5 text-ink-2" aria-hidden="true" />
          )}
          <span>{copiedKey === "am" ? "ተቀድቷል (አማ)" : "Copy አማ Bio"}</span>
        </button>

        <button
          type="button"
          onClick={() => void copyText("tiktok", tiktokBioUrl)}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
        >
          {copiedKey === "tiktok" ? (
            <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          ) : (
            <Copy className="h-3.5 w-3.5 text-ink-2" aria-hidden="true" />
          )}
          <span>{copiedKey === "tiktok" ? "Copied TikTok Link" : "Copy TikTok Bio"}</span>
        </button>

        <a
          href={telegramShareUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Post to Channel</span>
        </a>
      </div>
    </section>
  );
}
