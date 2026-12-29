"use client";

import Link from "next/link";
import { ArrowUpRight, Bookmark, Flame, ImageOff, Store, TrendingDown } from "lucide-react";
import type { CatalogItem, ShopSummary } from "@/lib/listings";
import { getCategoryLabel } from "@/lib/i18n";
import { formatETB, formatPostDate, formatRecencyLabel } from "./categories";
import { useLanguage } from "./LanguageProvider";
import { RecentlyViewedRail } from "./RecentlyViewedRail";
import { useWatchlist } from "./WatchlistProvider";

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
  const { isSaved, toggleSave } = useWatchlist();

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

      {/* P13: Fresh Drops Today Rail */}
      {freshDrops.length > 0 && (
        <section aria-labelledby="fresh-drops-heading" className="mb-8 sm:mb-10">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2
              id="fresh-drops-heading"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-2"
            >
              <Flame className="h-3.5 w-3.5 text-gold" aria-hidden="true" />
              {t("freshDropsTitle")}
            </h2>
            <span className="text-xs text-ink-3">{t("freshDropsSub")}</span>
          </div>

          <div className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:scroll-px-0 sm:px-0">
            {freshDrops.map((item) => {
              const detailHref = `/p/${encodeURIComponent(item.channel)}/${item.messageId}`;
              const saved = isSaved(item.id);
              const cover = item.images[0];
              return (
                <article
                  key={item.id}
                  className="group relative flex w-44 shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-line bg-surface transition-shadow motion-safe:hover:shadow-card sm:w-52"
                >
                  <Link
                    href={detailHref}
                    className="relative aspect-[4/5] w-full overflow-hidden bg-surface-2"
                  >
                    {cover ? (
                      <img
                        src={cover}
                        alt={item.title}
                        width={220}
                        height={275}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 motion-safe:group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-ink-3">
                        <ImageOff className="h-5 w-5" aria-hidden="true" />
                      </div>
                    )}

                    <span className="absolute left-2 top-2 rounded-full bg-surface/90 px-2 py-0.5 text-[10px] font-semibold text-ink backdrop-blur-sm">
                      {getCategoryLabel(item.category, locale)}
                    </span>
                  </Link>

                  <button
                    type="button"
                    aria-pressed={saved}
                    aria-label={saved ? `${t("savedItem")}: ${item.title}` : `${t("saveItem")}: ${item.title}`}
                    onClick={() => toggleSave(item)}
                    className="absolute right-1.5 top-1.5 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-surface/85 text-ink backdrop-blur-sm transition-colors hover:bg-surface"
                  >
                    <Bookmark
                      className={`h-4 w-4 ${
                        saved ? "fill-accent text-accent" : "text-ink-2"
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  <div className="flex flex-1 flex-col p-3">
                    <p className="truncate text-sm font-bold text-ink tabular-nums">
                      {formatETB(item.priceETB)}
                    </p>
                    <Link
                      href={detailHref}
                      className="mt-0.5 line-clamp-1 text-xs font-medium text-ink transition-colors hover:text-accent"
                    >
                      {item.title}
                    </Link>
                    <div className="mt-auto flex items-center justify-between gap-2 pt-2 text-[11px] text-ink-3">
                      <Link
                        href={`/s/${encodeURIComponent(item.channel)}`}
                        className="truncate font-semibold text-accent hover:underline"
                        translate="no"
                      >
                        @{item.channel}
                      </Link>
                      <span className="shrink-0 tabular-nums">
                        {formatPostDate(item.postedAt)}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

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
