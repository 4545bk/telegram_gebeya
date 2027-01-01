"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Car,
  Check,
  Laptop,
  LayoutGrid,
  Loader2,
  Search,
  Shirt,
  Smartphone,
  Sparkles,
} from "lucide-react";
import type { CatalogItem } from "@/lib/listings";
import { readRecentlyViewed } from "@/lib/recently-viewed";
import { readTasteProfile } from "@/lib/taste";
import { useCity } from "../CityProvider";
import { useLanguage } from "../LanguageProvider";
import { MobileProductCard, formatMobilePrice } from "./ProductCard";
import type { CardProduct, CardShop } from "./types";

type FeedKey = "forYou" | "trending" | "following";

const API_FEED_MODE: Record<FeedKey, "for_you" | "trending" | "following"> = {
  forYou: "for_you",
  trending: "trending",
  following: "following",
};

interface MobileHomeProps {
  feeds: Record<FeedKey, CardProduct[]>;
  shops: CardShop[];
  listings: CardProduct[];
  shopCount: number;
  totalListings: number;
  hasMore: boolean;
}

function catalogItemToCard(item: CatalogItem): CardProduct {
  return {
    id: item.id,
    href: `/p/${encodeURIComponent(item.channel)}/${item.messageId}`,
    title: item.title,
    price: item.priceETB,
    shop: `@${item.channel}`,
    image: item.images[0] ?? null,
  };
}

const MobileGrid = ({
  items,
  prioritizeFirst = false,
}: {
  items: CardProduct[];
  prioritizeFirst?: boolean;
}) => (
  <div className="grid grid-cols-2 gap-x-2.5 gap-y-3.5 px-3.5">
    {items.map((p, idx) => (
      <MobileProductCard key={p.id} p={p} priority={prioritizeFirst && idx < 4} />
    ))}
  </div>
);

export function MobileHome({
  feeds: initialFeeds,
  shops,
  listings: initialListings,
  shopCount,
  totalListings,
  hasMore: initialHasMore,
}: MobileHomeProps) {
  const { locale, t } = useLanguage();
  const { city, strictCity } = useCity();

  const [feed, setFeed] = useState<FeedKey>("forYou");
  const [feeds, setFeeds] = useState<Record<FeedKey, CardProduct[]>>(initialFeeds);
  const [feedLoading, setFeedLoading] = useState(false);

  const [recent, setRecent] = useState<CardProduct[]>([]);

  const [listings, setListings] = useState<CardProduct[]>(initialListings);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingMore, setLoadingMore] = useState(false);

  // Hydrate recently viewed strip from real localStorage history
  useEffect(() => {
    const entries = readRecentlyViewed();
    setRecent(
      entries.slice(0, 8).map((entry) => ({
        id: entry.id,
        href: `/p/${encodeURIComponent(entry.channel)}/${entry.messageId}`,
        title: entry.title,
        price: entry.priceETB,
        shop: `@${entry.channel}`,
        image: entry.image,
      }))
    );
  }, []);

  // Hydrate live personalized/following feed from /api/feed when switching tabs or on mount if taste signals exist
  useEffect(() => {
    const taste = readTasteProfile();
    const shouldFetch =
      feed === "following" ||
      (feed === "forYou" && taste.signalCount > 0) ||
      (feed === "trending" && feeds.trending.length === 0);

    if (!shouldFetch) return;

    let cancelled = false;
    setFeedLoading(true);
    fetch("/api/feed", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: API_FEED_MODE[feed],
        limit: 6,
        taste,
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { items?: CatalogItem[] } | null) => {
        if (cancelled || !data || !Array.isArray(data.items)) return;
        const mapped = data.items.slice(0, 6).map(catalogItemToCard);
        setFeeds((prev) => ({
          ...prev,
          [feed]: mapped.length > 0 || feed === "following" ? mapped : prev[feed],
        }));
      })
      .catch(() => {
        // Keep SSR fallback feed silently on offline error
      })
      .finally(() => {
        if (!cancelled) setFeedLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feed]);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const params = new URLSearchParams({
        page: String(nextPage),
        limit: "24",
        sort: "newest",
      });
      if (city) params.set("city", city);
      if (strictCity) params.set("strictCity", "1");

      const res = await fetch(`/api/search?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        items?: CatalogItem[];
        page?: number;
        totalPages?: number;
      };
      const incoming = Array.isArray(data.items)
        ? data.items.map(catalogItemToCard)
        : [];
      setListings((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        const merged = [...prev];
        for (const item of incoming) {
          if (!seen.has(item.id)) {
            seen.add(item.id);
            merged.push(item);
          }
        }
        return merged;
      });
      setPage(nextPage);
      setHasMore(
        typeof data.totalPages === "number"
          ? nextPage < data.totalPages
          : incoming.length >= 24
      );
    } catch {
      // Ignore transient network errors
    } finally {
      setLoadingMore(false);
    }
  };

  const quickItems = [
    { href: "/categories?group=phones", label: t("mobileQuickPhones"), Icon: Smartphone },
    { href: "/categories?group=fashion", label: t("mobileQuickFashion"), Icon: Shirt },
    { href: "/categories?group=cars", label: t("mobileQuickCars"), Icon: Car },
    { href: "/categories?group=electronics", label: t("mobileQuickElectronics"), Icon: Laptop },
    { href: "/categories", label: t("mobileQuickAll"), Icon: LayoutGrid },
  ];

  const feedTabs: Array<[FeedKey, string]> = [
    ["forYou", t("mobileFeedForYou")],
    ["trending", t("mobileFeedTrending")],
    ["following", t("mobileFeedFollowing")],
  ];

  const pricePills = [
    { href: "/?filters=1#catalog-section", label: t("filtersLabel") },
    { href: "/?maxPrice=1000#catalog-section", label: "≤1,000" },
    { href: "/?minPrice=1000&maxPrice=5000#catalog-section", label: "1K–5K" },
    { href: "/?minPrice=5000&maxPrice=25000#catalog-section", label: "5K–25K" },
    { href: "/?filters=location#catalog-section", label: t("mobileFilterLocation") },
  ];

  const activeFeedItems = feeds[feed];

  return (
    <div className="-mx-3 overflow-x-clip bg-canvas pb-8 font-sans text-ink sm:-mx-6 md:hidden">
      {/* Top 4-tab mode row */}
      <nav
        aria-label={t("mobileProducts")}
        className="no-scrollbar flex items-center justify-between gap-2 overflow-x-auto px-3.5 pt-1 text-[13px] font-semibold"
      >
        <button
          type="button"
          onClick={() => {
            window.dispatchEvent(new CustomEvent("tg:open-ai"));
          }}
          className="inline-flex shrink-0 items-center gap-1 py-2.5 text-ink"
        >
          <span>{t("mobileAiMode")}</span>
          <Sparkles size={14} aria-hidden="true" />
        </button>
        <span className="shrink-0 border-b-[3px] border-brand py-2.5 font-bold text-ink">
          {t("mobileProducts")}
        </span>
        <Link href="/shops" prefetch className="shrink-0 py-2.5 text-ink">
          {t("mobileVerifiedShops")}
        </Link>
        <Link
          href="/?sector=job#catalog-section"
          className="shrink-0 py-2.5 text-ink"
        >
          {t("mobileJobs")}
        </Link>
      </nav>

      {/* Single Pill Search Bar */}
      <form action="/" method="get" className="px-3.5 py-2.5">
        <div className="flex h-[50px] items-center rounded-full border-2 border-brand bg-surface pl-4 pr-1 transition-shadow focus-within:ring-2 focus-within:ring-brand/20">
          <input
            name="q"
            aria-label={t("mobileSearchProducts")}
            placeholder={t("mobileSearchPlaceholder")}
            className="min-w-0 flex-1 border-0 bg-transparent text-base text-ink outline-none placeholder:text-ink-3 focus:outline-none focus-visible:outline-none"
          />
          <button
            type="submit"
            aria-label={t("mobileSearchProducts")}
            className="flex h-10 w-[52px] shrink-0 items-center justify-center rounded-full bg-brand text-accent-ink"
          >
            <Search size={18} aria-hidden="true" />
          </button>
        </div>
      </form>

      {/* 5 Quick Category Icons */}
      <div className="grid grid-cols-5 gap-1 px-3 pb-2">
        {quickItems.map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            prefetch
            className="flex min-w-0 flex-col items-center gap-1 text-center text-[11px] font-semibold tracking-tight text-ink"
          >
            <span className="flex size-12 items-center justify-center rounded-2xl bg-accent-soft text-brand">
              <Icon size={23} aria-hidden="true" />
            </span>
            <span className="w-full truncate">{label}</span>
          </Link>
        ))}
      </div>

      {/* Single-count Trust Line */}
      <p className="mx-3.5 flex items-start gap-1.5 text-xs leading-snug text-ink-2">
        <Check size={13} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
        <span className="tabular-nums">
          {shopCount.toLocaleString("en-US")} {t("mobileTrustLineSuffix")} ·{" "}
          {totalListings.toLocaleString("en-US")} {t("statListings").toLowerCase()}
        </span>
      </p>

      {/* Personalized Feed Tabs: For You / Trending / Following */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-3.5 py-2.5">
        {feedTabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFeed(key)}
            aria-pressed={feed === key}
            className={`h-9 shrink-0 rounded-[10px] px-3.5 text-[13px] font-semibold transition-colors ${
              feed === key
                ? "bg-brand text-accent-ink"
                : "bg-accent-soft text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeFeedItems.length > 0 ? (
        <div className={feedLoading ? "opacity-70 transition-opacity" : ""}>
          <MobileGrid items={activeFeedItems} prioritizeFirst />
        </div>
      ) : (
        <div className="mx-3.5 rounded-2xl border border-line bg-surface p-4 text-center">
          <p className="text-xs text-ink-2">{t("mobileFollowingEmpty")}</p>
          <Link
            href="/shops"
            className="mt-2 inline-flex min-h-9 items-center rounded-full bg-brand px-4 text-xs font-semibold text-accent-ink"
          >
            {t("mobileVerifiedShops")}
          </Link>
        </div>
      )}

      {/* Featured Storefronts Horizontal Strip */}
      {shops.length > 0 && (
        <>
          <div className="flex items-center justify-between px-3.5 pb-2.5 pt-5">
            <h2 className="text-base font-bold text-ink">{t("storefrontsTitle")}</h2>
            <Link
              href="/shops"
              className="py-2 text-[13px] font-medium text-ink-2 tabular-nums"
            >
              {shopCount.toLocaleString("en-US")} {t("storefrontsActive")} →
            </Link>
          </div>
          <div className="no-scrollbar flex gap-2.5 overflow-x-auto px-3.5">
            {shops.map((s) => (
              <Link
                key={s.handle}
                href={s.href}
                className="w-[230px] shrink-0 rounded-2xl border border-line bg-surface p-3"
              >
                <p className="truncate text-[13px] font-bold text-ink" translate="no">
                  @{s.handle}
                </p>
                <p className="text-xs text-ink-2 tabular-nums">
                  {s.available} {t("headerAvailable")}
                </p>
                <p className="mt-0.5 break-words text-[13px] font-bold tabular-nums text-ink">
                  {s.priceRange ?? t("mobileViewShop")}
                </p>
              </Link>
            ))}
          </div>
        </>
      )}

      {/* Recently Viewed Horizontal Strip (Live localStorage history) */}
      {recent.length > 0 && (
        <>
          <h2 className="px-3.5 pb-2.5 pt-5 text-base font-bold text-ink">
            {t("mobileRecentlyViewed")}
          </h2>
          <div className="no-scrollbar flex gap-2.5 overflow-x-auto px-3.5">
            {recent.map((p) => (
              <Link key={p.id} href={p.href} className="w-[120px] shrink-0">
                <div className="relative h-[130px] overflow-hidden rounded-xl bg-surface-2">
                  {p.image ? (
                    <Image
                      src={p.image}
                      alt={p.title}
                      fill
                      sizes="120px"
                      className="object-cover"
                    />
                  ) : (
                    <span className="flex h-full items-center justify-center text-[11px] text-ink-3">
                      {locale === "am" ? "ምስል የለም" : "No photo"}
                    </span>
                  )}
                </div>
                <p className="mt-1 break-words text-[13px] font-bold tabular-nums leading-tight text-ink">
                  {formatMobilePrice(p.price, t("priceOnRequest"))}
                </p>
              </Link>
            ))}
          </div>
        </>
      )}

      {/* Quick Filter & Price Pills */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto px-3.5 pb-2.5 pt-5">
        {pricePills.map((f) => (
          <Link
            key={f.href}
            href={f.href}
            className="flex h-9 shrink-0 items-center rounded-full border border-line-strong bg-surface px-3.5 text-[13px] font-semibold text-ink"
          >
            {f.label}
          </Link>
        ))}
      </div>

      {/* Main 2-Column Listings Grid + Load More (no verbose pagination text) */}
      <MobileGrid items={listings} />

      {hasMore && (
        <div className="mt-5 px-3.5">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => void handleLoadMore()}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-line-strong bg-surface px-4 text-sm font-semibold text-ink disabled:opacity-60"
          >
            {loadingMore && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            <span>{loadingMore ? t("loadingMore") : t("loadMore")}</span>
          </button>
        </div>
      )}
    </div>
  );
}
