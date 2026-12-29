"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowLeft,
  BarChart3,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  MousePointerClick,
  Store,
  TrendingUp,
} from "lucide-react";
import type { ShopInsightsData } from "@/lib/analytics";
import type { CatalogItem, ShopSummary } from "@/lib/listings";
import { formatETB, formatRecencyLabel } from "./categories";

interface ShopInsightsClientProps {
  shop: ShopSummary;
  insights: ShopInsightsData;
  items: CatalogItem[];
}

export function ShopInsightsClient({
  shop,
  insights,
  items,
}: ShopInsightsClientProps) {
  const [pitchCopied, setPitchCopied] = useState(false);

  const itemByMessageId = new Map(items.map((i) => [i.messageId, i]));
  const recency = formatRecencyLabel(shop.lastActiveAt);

  const maxDailyTotal = Math.max(
    1,
    ...insights.dailySeries.map(
      (d) => d.shopViews + d.productViews + d.telegramClicks
    )
  );

  const pitchText = [
    `Selam @${shop.channel}!`,
    `Your free Telegram Gebeya web storefront is live with ${shop.availableCount} searchable items:`,
    `https://telegram-gebeya.vercel.app/s/${shop.channel}`,
    "",
    `Last 30 days on Telegram Gebeya:`,
    `- Storefront & product views: ${insights.last30Days.shopViews + insights.last30Days.productViews}`,
    `- Direct buyer clicks to your Telegram: ${insights.last30Days.telegramClicks}`,
    "",
    `Put this link in your TikTok/Instagram/Telegram bio so buyers can filter by price & size — and claim your store anytime for free!`,
  ].join("\n");

  const handleCopyPitch = async () => {
    try {
      await navigator.clipboard.writeText(pitchText);
      setPitchCopied(true);
      setTimeout(() => setPitchCopied(false), 2000);
    } catch {
      setPitchCopied(false);
    }
  };

  return (
    <main id="main-content" className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/s/${encodeURIComponent(shop.channel)}`}
          className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-ink-2 transition-colors hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to @{shop.channel} storefront
        </Link>
        <span className="rounded-full border border-line bg-surface px-3 py-1 text-[11px] font-semibold text-ink-2">
          Merchant Pitch Report · Unlisted
        </span>
      </div>

      {/* Screenshot-Ready Merchant Pitch Header Card */}
      <section className="rounded-3xl border border-line bg-surface p-5 sm:p-7">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-line bg-surface-2">
              {shop.previewImage ? (
                <img
                  src={shop.previewImage}
                  alt={shop.name}
                  width={64}
                  height={64}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-lg font-bold uppercase text-accent">
                  {shop.channel.slice(0, 2)}
                </div>
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1
                  className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
                  translate="no"
                >
                  @{shop.channel}
                </h1>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    shop.claimed
                      ? "bg-gold-soft text-gold"
                      : "bg-accent-soft text-accent"
                  }`}
                >
                  {shop.claimed ? "Verified merchant" : "Unclaimed storefront"}
                </span>
                {recency && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-0.5 text-xs text-ink-2">
                    <Clock className="h-3 w-3 text-accent" aria-hidden="true" />
                    {recency}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-ink-2 tabular-nums">
                {shop.availableCount} available · {shop.soldCount} sold ·{" "}
                {shop.totalCount} total indexed items
              </p>
            </div>
          </div>

          <a
            href={`https://t.me/${shop.channel}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
          >
            Message on Telegram
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        {/* KPI Cards */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
            <p className="inline-flex items-center gap-1.5 text-xs text-ink-2">
              <Store className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              Storefront views (7d)
            </p>
            <p className="mt-2 font-display text-2xl font-bold text-ink tabular-nums sm:text-3xl">
              {insights.last7Days.shopViews}
            </p>
            <p className="mt-1 text-[11px] text-ink-3 tabular-nums">
              30d total: {insights.last30Days.shopViews}
            </p>
          </div>

          <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
            <p className="inline-flex items-center gap-1.5 text-xs text-ink-2">
              <Eye className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              Product views (7d)
            </p>
            <p className="mt-2 font-display text-2xl font-bold text-ink tabular-nums sm:text-3xl">
              {insights.last7Days.productViews}
            </p>
            <p className="mt-1 text-[11px] text-ink-3 tabular-nums">
              30d total: {insights.last30Days.productViews}
            </p>
          </div>

          <div className="rounded-2xl border border-accent/30 bg-accent-soft/60 p-4">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
              <MousePointerClick className="h-3.5 w-3.5" aria-hidden="true" />
              Telegram clicks (7d)
            </p>
            <p className="mt-2 font-display text-2xl font-bold text-accent tabular-nums sm:text-3xl">
              {insights.last7Days.telegramClicks}
            </p>
            <p className="mt-1 text-[11px] text-ink-2 tabular-nums">
              30d total: {insights.last30Days.telegramClicks}
            </p>
          </div>

          <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
            <p className="inline-flex items-center gap-1.5 text-xs text-ink-2">
              <TrendingUp className="h-3.5 w-3.5 text-gold" aria-hidden="true" />
              Buyer CTR (30d)
            </p>
            <p className="mt-2 font-display text-2xl font-bold text-ink tabular-nums sm:text-3xl">
              {insights.last30Days.ctrPercent}%
            </p>
            <p className="mt-1 text-[11px] text-ink-3 tabular-nums">
              7d CTR: {insights.last7Days.ctrPercent}%
            </p>
          </div>
        </div>

        {/* 14-Day Activity Chart */}
        <div className="mt-7 rounded-2xl border border-line bg-canvas p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
              <BarChart3 className="h-4 w-4 text-accent" aria-hidden="true" />
              14-day buyer activity
            </h2>
            <div className="flex items-center gap-3 text-[11px] text-ink-2">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-accent" aria-hidden="true" />
                Telegram clicks
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-gold" aria-hidden="true" />
                Views
              </span>
            </div>
          </div>

          <div className="grid h-36 grid-cols-14 items-end gap-1.5 sm:gap-2">
            {insights.dailySeries.map((day) => {
              const views = day.shopViews + day.productViews;
              const total = views + day.telegramClicks;
              const viewsPct = Math.round((views / maxDailyTotal) * 100);
              const clicksPct = Math.round((day.telegramClicks / maxDailyTotal) * 100);
              return (
                <div
                  key={day.date}
                  title={`${day.date}: ${views} views, ${day.telegramClicks} Telegram clicks`}
                  className="flex h-full flex-col items-center justify-end gap-1"
                >
                  <div className="flex h-28 w-full flex-col justify-end overflow-hidden rounded-t-md bg-surface-2">
                    {total > 0 && (
                      <>
                        {viewsPct > 0 && (
                          <div
                            style={{ height: `${Math.max(viewsPct, 6)}%` }}
                            className="w-full bg-gold/75"
                          />
                        )}
                        {clicksPct > 0 && (
                          <div
                            style={{ height: `${Math.max(clicksPct, 8)}%` }}
                            className="w-full bg-accent"
                          />
                        )}
                      </>
                    )}
                  </div>
                  <span className="text-[9px] text-ink-3 tabular-nums">
                    {day.date.slice(8)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Top Clicked Listings + Copyable Merchant Pitch DM */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-3xl border border-line bg-surface p-5 lg:col-span-7">
          <h2 className="font-display text-lg font-semibold text-ink">
            Top buyer-engaged items
          </h2>
          <p className="mt-0.5 text-xs text-ink-2">
            Products receiving the most views and outbound Telegram clicks.
          </p>

          {insights.topProducts.length === 0 ? (
            <p className="mt-5 rounded-xl border border-dashed border-line-strong bg-surface-2/40 p-6 text-center text-xs text-ink-2">
              No product click data recorded yet for @{shop.channel}. Visit a product
              page or click Open on Telegram to see live numbers appear here.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {insights.topProducts.map((stat) => {
                const matched = itemByMessageId.get(stat.messageId);
                return (
                  <li
                    key={stat.messageId}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <Link
                      href={`/p/${encodeURIComponent(shop.channel)}/${stat.messageId}`}
                      className="min-w-0 flex-1 hover:text-accent"
                    >
                      <p className="truncate text-sm font-semibold text-ink">
                        {matched?.title ?? `Listing #${stat.messageId}`}
                      </p>
                      <p className="text-xs text-ink-2 tabular-nums">
                        {matched ? formatETB(matched.priceETB) : `#${stat.messageId}`}
                      </p>
                    </Link>
                    <div className="flex shrink-0 items-center gap-3 text-xs tabular-nums">
                      <span className="text-ink-2">{stat.productViews} views</span>
                      <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-semibold text-accent">
                        {stat.telegramClicks} clicks
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-3xl border border-line bg-surface p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-ink">
              Outreach pitch DM
            </h2>
            <button
              type="button"
              onClick={() => void handleCopyPitch()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
            >
              {pitchCopied ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy DM
                </>
              )}
            </button>
          </div>
          <p className="mt-1 text-xs text-ink-2">
            Screenshot the card above and paste this message when pitching @{shop.channel}.
          </p>
          <pre className="mt-3 whitespace-pre-wrap break-words rounded-2xl border border-line bg-surface-2 p-3.5 font-sans text-xs leading-relaxed text-ink">
            {pitchText}
          </pre>
        </section>
      </div>
    </main>
  );
}
