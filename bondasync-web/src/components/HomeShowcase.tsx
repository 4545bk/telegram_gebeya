"use client";

import Link from "next/link";
import { ArrowUpRight, ImageOff, Store, TrendingDown } from "lucide-react";
import type { CatalogItem, ShopSummary } from "@/lib/listings";
import { formatETB, formatRecencyLabel } from "./categories";
import { DiscoveryFeedSection } from "./DiscoveryFeedSection";
import { GebeyaConcierge } from "./GebeyaConcierge";
import { useLanguage } from "./LanguageProvider";
import { RecentlyViewedRail } from "./RecentlyViewedRail";

interface HomeShowcaseProps {
  shops: ShopSummary[];
  freshDrops: CatalogItem[];
  priceDrops?: CatalogItem[];
  totalCatalogCount: number;
  categoryCount: number;
}

export function HomeShowcase({
  shops,
  freshDrops,
  priceDrops = [],
  totalCatalogCount,
  categoryCount,
}: HomeShowcaseProps) {
  const { locale, t } = useLanguage();

  return (
    <>
      {/* Editorial Hero */}
      <section className="mb-8 border-b border-line pb-7 sm:mb-10 sm:pb-8">
        <p className="text-xs font-semibold text-accent">{t("brandSub")}</p>
        <h1 className="mt-2 max-w-3xl text-balance font-display text-3xl font-semibold leading-[1.12] tracking-tight text-ink sm:text-5xl">
          {t("heroTitle")}
        </h1>
        {locale === "en" && (
          <p lang="am" className="mt-2.5 text-base font-medium text-ink-2 sm:text-lg">
            የኢትዮጵያ ቴሌግራም ሱቆች በአንድ ፍለጋ
          </p>
        )}
        <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-ink-2 sm:text-base">
          {t("heroSubtitle")}
        </p>

        <dl className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-5 text-sm">
          <div>
            <dt className="text-xs text-ink-3">{t("statShops")}</dt>
            <dd className="mt-0.5 font-display text-xl font-semibold text-ink tabular-nums">
              {shops.length}
            </dd>
          </div>
          <div aria-hidden="true" className="h-8 w-px bg-line" />
          <div>
            <dt className="text-xs text-ink-3">{t("statListings")}</dt>
            <dd className="mt-0.5 font-display text-xl font-semibold text-ink tabular-nums">
              {totalCatalogCount}
            </dd>
          </div>
          <div aria-hidden="true" className="h-8 w-px bg-line" />
          <div>
            <dt className="text-xs text-ink-3">{t("statCategories")}</dt>
            <dd className="mt-0.5 font-display text-xl font-semibold text-ink tabular-nums">
              {categoryCount}
            </dd>
          </div>
          <div className="sm:ml-auto">
            <GebeyaConcierge />
          </div>
        </dl>
      </section>

      {/* Phase 2A: Recently Viewed (client localStorage, renders only when non-empty) */}
      <RecentlyViewedRail />

      {/* Phase 2A: Price Drops Rail (renders only when verified price drops exist) */}
      {priceDrops.length > 0 && (
        <section aria-labelledby="price-drops-heading" className="mb-8 sm:mb-10">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2
              id="price-drops-heading"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-gold"
            >
              <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
              {locale === "am" ? "ዋጋ የቀነሱ እቃዎች" : "Price drops"}
            </h2>
            <span className="text-xs text-ink-3 tabular-nums">
              {priceDrops.length} deal{priceDrops.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:scroll-px-0 sm:px-0">
            {priceDrops.map((item) => (
              <Link
                key={item.id}
                href={`/p/${encodeURIComponent(item.channel)}/${item.messageId}`}
                className="group flex w-60 shrink-0 snap-start items-center gap-3 rounded-2xl border border-gold/30 bg-surface p-2.5 transition-shadow motion-safe:hover:shadow-card"
              >
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-surface-2">
                  {item.images[0] ? (
                    <img
                      src={item.images[0]}
                      alt={item.title}
                      width={64}
                      height={64}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-ink-3">
                      <ImageOff className="h-4 w-4" aria-hidden="true" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-md bg-gold-soft px-1.5 py-0.5 text-[10px] font-bold text-gold tabular-nums">
                      -{item.priceDropPercent}%
                    </span>
                    {item.previousPriceETB && (
                      <span className="truncate text-[11px] text-ink-3 line-through tabular-nums">
                        {formatETB(item.previousPriceETB)}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-sm font-bold text-ink tabular-nums">
                    {formatETB(item.priceETB)}
                  </p>
                  <p className="truncate text-xs text-ink-2 group-hover:text-accent">
                    {item.title}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* P38-P39: Personalized For You / Trending / Following Discovery Feed */}
      <DiscoveryFeedSection initialDrops={freshDrops} />

      {/* Horizontal Featured Storefronts Rail */}
      {shops.length > 0 && (
        <section aria-labelledby="storefronts-heading" className="mb-8 sm:mb-10">
          <div className="mb-3 flex items-center justify-between">
            <h2
              id="storefronts-heading"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-2"
            >
              <Store className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              {t("storefrontsTitle")}
            </h2>
            <span className="text-xs text-ink-3 tabular-nums">
              {shops.length} {t("storefrontsActive")}
            </span>
          </div>

          <div className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:scroll-px-0 sm:px-0">
            {shops.map((shopItem) => {
              const recency = formatRecencyLabel(shopItem.lastActiveAt);
              return (
              <Link
                key={shopItem.channel}
                href={`/s/${shopItem.channel}`}
                className="group flex w-64 shrink-0 snap-start items-center gap-3 rounded-2xl border border-line bg-surface p-3 transition-shadow motion-safe:hover:shadow-card"
              >
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-surface-2">
                  {shopItem.previewImage ? (
                    <img
                      src={shopItem.previewImage}
                      alt={shopItem.name}
                      width={56}
                      height={56}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 motion-safe:group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-sm font-bold uppercase text-ink-2">
                      {shopItem.channel.slice(0, 2)}
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <p
                      className="truncate text-sm font-semibold text-ink transition-colors group-hover:text-accent"
                      translate="no"
                    >
                      @{shopItem.channel}
                    </p>
                    <ArrowUpRight
                      className="h-4 w-4 shrink-0 text-ink-3 transition-transform group-hover:text-accent motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-0.5 truncate text-xs text-ink-2 tabular-nums">
                    {shopItem.availableCount} {t("headerAvailable")}
                    {recency ? ` · ${recency}` : ` · ${shopItem.soldCount} ${t("sold").toLowerCase()}`}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] font-semibold text-ink tabular-nums">
                    {shopItem.minPriceETB !== null && shopItem.maxPriceETB !== null
                      ? shopItem.minPriceETB === shopItem.maxPriceETB
                        ? `${shopItem.minPriceETB.toLocaleString("en-US")} ETB`
                        : `${shopItem.minPriceETB.toLocaleString("en-US")} – ${shopItem.maxPriceETB.toLocaleString("en-US")} ETB`
                      : t("checkTelegram")}
                  </p>
                </div>
              </Link>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
