"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  Handshake,
  ImageOff,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  TrendingDown,
  Trophy,
} from "lucide-react";
import type { MobileCategoryStats } from "@/lib/categories";
import { getCategoryLabel } from "@/lib/i18n";
import type { CatalogItem, Category, ShopSummary } from "@/lib/listings";
import { CATEGORY_META, formatETB, formatRecencyLabel } from "./categories";
import {
  CategoryMegaMenu,
  type CategoryShowcaseData,
} from "./CategoryMegaMenu";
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
  showcase?: CategoryShowcaseData;
  mobileStats?: MobileCategoryStats;
  isLandingView?: boolean;
}

type SearchMode = "ai" | "products" | "shops" | "jobs";

const BENTO_CATEGORIES: Category[] = [
  "phones",
  "fashion",
  "shoes",
  "electronics",
  "furniture",
  "cosmetics",
  "cars",
  "toys",
  "home",
];

export function HomeShowcase({
  shops,
  freshDrops,
  priceDrops = [],
  totalCatalogCount,
  showcase,
  mobileStats,
  isLandingView = true,
}: HomeShowcaseProps) {
  const safeShowcase: CategoryShowcaseData = showcase ?? {
    forYou: [],
    byCategory: {},
    spotlight: [],
  };
  const { locale, t } = useLanguage();
  const router = useRouter();

  const [searchMode, setSearchMode] = useState<SearchMode>("products");
  const [heroQuery, setHeroQuery] = useState("");
  const [megaOpen, setMegaOpen] = useState(false);
  const [megaCategory, setMegaCategory] = useState<string>("for_you");

  useEffect(() => {
    const onOpenMega = (event: Event) => {
      const custom = event as CustomEvent<{ category?: string }>;
      setMegaCategory(custom.detail?.category ?? "for_you");
      setMegaOpen(true);
    };
    window.addEventListener("tg:open-mega-menu", onOpenMega);
    return () => window.removeEventListener("tg:open-mega-menu", onOpenMega);
  }, []);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = heroQuery.trim();

    if (searchMode === "ai") {
      window.dispatchEvent(
        new CustomEvent("tg:open-ai", { detail: { prompt: clean } })
      );
      return;
    }

    const sp = new URLSearchParams();
    if (clean) sp.set("q", clean);
    if (searchMode === "jobs") {
      sp.set("sector", "job");
    } else if (searchMode === "shops" && clean) {
      const cleanHandle = clean.replace(/^@+/, "").toLowerCase();
      const matchedShop = shops.find(
        (s) =>
          s.channel === cleanHandle ||
          s.name.toLowerCase().includes(cleanHandle)
      );
      if (matchedShop) {
        router.push(`/s/${encodeURIComponent(matchedShop.channel)}`);
        return;
      }
    }

    const qs = sp.toString();
    router.push(qs ? `/?${qs}#catalog-section` : "/#catalog-section");
  };

  const placeholderByMode: Record<SearchMode, string> = {
    ai:
      locale === "am"
        ? "ለምሳሌ፡ ቦሌ ውስጥ ከ50,000 ብር በታች ላፕቶፕ ፈልግልኝ..."
        : 'Ask AI: "iPhone in Bole under 70k" or "gift for mom under 3000"...',
    products:
      locale === "am"
        ? "ስልክ፣ ጫማ፣ ጃኬት፣ ላፕቶፕ፣ ሶፋ ወይም @ቻናል ይፈልጉ..."
        : "Search phones, sneakers, jackets, laptops, furniture, or @shop...",
    shops:
      locale === "am"
        ? "የቴሌግራም ሱቅ ስም ይፈልጉ (ለምሳሌ @binabonda)..."
        : "Search verified Ethiopian Telegram storefronts (@binabonda, etc.)...",
    jobs:
      locale === "am"
        ? "የስራ ማስታወቂያ፣ ስኮላርሺፕ ወይም ኮርስ ይፈልጉ..."
        : "Search Addis jobs, remote engineering roles, scholarships...",
  };

  const hotPickItem = priceDrops[0] ?? freshDrops[0] ?? null;

  return (
    <>
      {/* Hidden/Mounted Gebeya Concierge Modal Controller (triggered via AI Mode tab or button) */}
      <div className="sr-only">
        <GebeyaConcierge />
      </div>

      {/* Alibaba-Style Centered Search Hero with Subtle Warm White Top Glow */}
      <section className="-mx-3 mb-6 border-b border-line bg-gradient-to-b from-hero-tint via-surface to-surface px-3 pb-6 pt-5 sm:-mx-6 sm:px-6 sm:pb-8 sm:pt-8">
        <div className="mx-auto max-w-3xl text-center">
          {/* Mode Switcher Tabs (Alibaba Screenshot #5) */}
          <div
            role="tablist"
            aria-label="Search mode"
            className="no-scrollbar mb-3.5 flex items-center justify-center gap-4 overflow-x-auto sm:gap-7"
          >
            <button
              type="button"
              role="tab"
              aria-selected={searchMode === "ai"}
              onClick={() => setSearchMode("ai")}
              className={`relative inline-flex min-h-10 shrink-0 items-center gap-1.5 pb-1.5 text-sm font-bold transition-colors sm:text-base ${
                searchMode === "ai"
                  ? "text-accent after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:rounded-full after:bg-accent"
                  : "text-ink hover:text-accent"
              }`}
            >
              <span>{locale === "am" ? "AI ሁነታ" : "AI Mode"}</span>
              <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            </button>

            <span aria-hidden="true" className="h-4 w-px bg-line-strong" />

            <button
              type="button"
              role="tab"
              aria-selected={searchMode === "products"}
              onClick={() => setSearchMode("products")}
              className={`relative inline-flex min-h-10 shrink-0 items-center pb-1.5 text-sm font-bold transition-colors sm:text-base ${
                searchMode === "products"
                  ? "text-accent after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:rounded-full after:bg-accent"
                  : "text-ink hover:text-accent"
              }`}
            >
              {locale === "am" ? "እቃዎች" : "Products"}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={searchMode === "shops"}
              onClick={() => setSearchMode("shops")}
              className={`relative inline-flex min-h-10 shrink-0 items-center pb-1.5 text-sm font-bold transition-colors sm:text-base ${
                searchMode === "shops"
                  ? "text-accent after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:rounded-full after:bg-accent"
                  : "text-ink hover:text-accent"
              }`}
            >
              {locale === "am" ? "ሱቆች" : "Verified Shops"}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={searchMode === "jobs"}
              onClick={() => setSearchMode("jobs")}
              className={`relative inline-flex min-h-10 shrink-0 items-center pb-1.5 text-sm font-bold transition-colors sm:text-base ${
                searchMode === "jobs"
                  ? "text-accent after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:rounded-full after:bg-accent"
                  : "text-ink hover:text-accent"
              }`}
            >
              {locale === "am" ? "ስራዎች" : "Jobs"}
            </button>
          </div>

          {/* Big High-Contrast Pill Search Bar */}
          <form
            onSubmit={handleHeroSearch}
            className="flex items-center overflow-hidden rounded-full border-2 border-brand bg-surface p-1.5 shadow-card transition-shadow focus-within:ring-4 focus-within:ring-brand/15"
          >
            <label htmlFor="hero-global-search" className="sr-only">
              Search HuluTera
            </label>
            <input
              id="hero-global-search"
              type="search"
              value={heroQuery}
              onChange={(e) => setHeroQuery(e.target.value)}
              placeholder={placeholderByMode[searchMode]}
              className="min-h-11 min-w-0 flex-1 border-0 bg-transparent pl-4 pr-2 text-sm text-ink outline-none placeholder:text-ink-3 focus:outline-none focus-visible:outline-none sm:pl-5 sm:text-base"
            />
            <button
              type="submit"
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-accent px-5 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover sm:px-7"
            >
              {searchMode === "ai" ? (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Search className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {searchMode === "ai"
                  ? locale === "am"
                    ? "ጠይቅ"
                    : "Ask AI"
                  : locale === "am"
                    ? "ፈልግ"
                    : "Search"}
              </span>
            </button>
          </form>

          {/* 3-Pillar Alibaba Trust Strip */}
          <div className="mt-6 grid grid-cols-1 gap-3 border-t border-line/80 pt-5 text-left sm:grid-cols-3 sm:gap-5">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-ink">
                  {locale === "am" ? "የተረጋገጡ የአዲስ ሱቆች" : "Verified Addis Shops"}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-ink-2 tabular-nums">
                  {shops.length} active channels · 0–100 Trust Score
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gold-soft text-gold">
                <Handshake className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-ink">
                  {locale === "am" ? "ቀጥታ ድርድር በቴሌግራም" : "Direct Telegram & Make Offer"}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-ink-2">
                  Negotiate ETB prices directly with zero middleman fees
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-ink">
                  {locale === "am" ? "በAI ፈጣን ፍለጋ" : "Shop Smarter with AI Mode"}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-ink-2 tabular-nums">
                  Bilingual English &amp; Amharic search across {totalCatalogCount}+ items
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Alibaba 5-Column Discovery Bento (Landing View Only) */}
      {isLandingView && (
        <section
          aria-label="Category discovery and hot picks"
          className="mb-8 grid grid-cols-1 gap-3.5 md:grid-cols-12"
        >
          {/* Col 1: Left Category Sidebar Rail (opens 2-Pane Visual Mega-Menu!) */}
          <div className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface-2 p-2 md:col-span-3">
            <button
              type="button"
              onClick={() => {
                setMegaCategory("for_you");
                setMegaOpen(true);
              }}
              className="flex min-h-10 items-center justify-between gap-2 rounded-xl px-2.5 text-left text-xs font-bold text-ink transition-colors hover:bg-surface hover:text-accent"
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Star className="h-4 w-4 text-accent" aria-hidden="true" />
                <span>{locale === "am" ? "ለእርስዎ ምድቦች" : "Categories for you"}</span>
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
            </button>

            <div className="mt-0.5 flex flex-row gap-1 overflow-x-auto no-scrollbar md:flex-col md:overflow-visible">
              {BENTO_CATEGORIES.slice(0, 6).map((cat) => {
                const meta = CATEGORY_META[cat];
                const Icon = meta.icon;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setMegaCategory(cat);
                      setMegaOpen(true);
                    }}
                    className="flex min-h-10 shrink-0 items-center justify-between gap-2 rounded-xl px-2.5 text-left text-xs font-medium text-ink-2 transition-colors hover:bg-surface hover:text-ink"
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <Icon className="h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
                      <span className="truncate">{getCategoryLabel(cat, locale)}</span>
                    </span>
                    <ChevronRight
                      className="hidden h-3.5 w-3.5 shrink-0 text-ink-3 md:block"
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cols 2–4: 3 Alibaba "Frequently Searched" Spotlight Photo Cards */}
          <div className="grid grid-cols-3 gap-3 md:col-span-6">
            {safeShowcase.spotlight.slice(0, 3).map((spot) => (
              <Link
                key={spot.category}
                href={`/?category=${encodeURIComponent(spot.category)}#catalog-section`}
                className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-line bg-surface-2 p-3 transition-shadow motion-safe:hover:shadow-card sm:p-4"
              >
                <div>
                  <p className="text-[11px] font-medium text-ink-2">
                    {locale === "am" ? "ብዙ የተፈለገ" : "Frequently searched"}
                  </p>
                  <p className="mt-0.5 truncate text-xs font-bold text-ink group-hover:text-accent sm:text-sm">
                    {spot.label}
                  </p>
                </div>
                <div className="mt-3 aspect-square w-full overflow-hidden rounded-xl bg-surface">
                  {spot.image ? (
                    <img
                      src={spot.image}
                      alt={spot.label}
                      width={240}
                      height={240}
                      loading="eager"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 motion-safe:group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-ink-3">
                      <ImageOff className="h-6 w-6" aria-hidden="true" />
                    </div>
                  )}
                </div>
              </Link>
            ))}
          </div>

          {/* Col 5: Vibrant Alibaba-Style "Hot Picks" Promo Card */}
          <Link
            href="/trending"
            className="group relative flex flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-promo-from to-promo-to p-4 text-accent-ink transition-transform motion-safe:hover:-translate-y-0.5 md:col-span-3"
          >
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-surface/20 px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-xs">
                <Trophy className="h-3 w-3" aria-hidden="true" />
                {locale === "am" ? "የአዲስ ምርጥ ቅናሾች" : "Addis Daily Digest"}
              </span>
              <h2 className="mt-2 font-display text-xl font-bold tracking-tight">
                {locale === "am" ? "ምርጥ ቅናሾች" : "Hot picks"}
              </h2>
              <p className="mt-0.5 text-xs opacity-90">
                {locale === "am"
                  ? "በአዲስ አበባ ዝቅተኛ ዋጋ ያላቸው እቃዎች"
                  : "Discover price drops & top deals"}
              </p>
            </div>

            {hotPickItem?.images[0] && (
              <div className="my-3 flex items-center gap-2.5 rounded-xl bg-surface/15 p-2 backdrop-blur-xs">
                <img
                  src={hotPickItem.images[0]}
                  alt={hotPickItem.title}
                  width={52}
                  height={52}
                  referrerPolicy="no-referrer"
                  className="h-13 w-13 shrink-0 rounded-lg object-cover"
                />
                <div className="min-w-0">
                  <p className="line-clamp-1 text-xs font-semibold">
                    {hotPickItem.title}
                  </p>
                  <p className="mt-0.5 text-xs font-bold tabular-nums">
                    {formatETB(hotPickItem.priceETB)}
                  </p>
                </div>
              </div>
            )}

            <span className="inline-flex min-h-10 w-full items-center justify-center rounded-full bg-surface px-4 text-xs font-bold text-ink transition-colors group-hover:bg-surface-2">
              {locale === "am" ? "ሁሉንም ይመልከቱ" : "View more"}
            </span>
          </Link>
        </section>
      )}

      {/* Recently Viewed (only renders when user has view history) */}
      <RecentlyViewedRail />

      {/* Price Drops Rail */}
      {priceDrops.length > 0 && (
        <section aria-labelledby="price-drops-heading" className="mb-8">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2
              id="price-drops-heading"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-ink"
            >
              <TrendingDown className="h-4 w-4 text-accent" aria-hidden="true" />
              {locale === "am" ? "ዋጋ የቀነሱ እቃዎች" : "Price drops today"}
            </h2>
            <span className="text-xs text-ink-3 tabular-nums">
              {priceDrops.length} deal{priceDrops.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="no-scrollbar -mx-3 flex snap-x scroll-px-3 gap-3 overflow-x-auto px-3 pb-1 sm:mx-0 sm:scroll-px-0 sm:px-0">
            {priceDrops.map((item) => (
              <Link
                key={item.id}
                href={`/p/${encodeURIComponent(item.channel)}/${item.messageId}`}
                className="group flex w-60 shrink-0 snap-start items-center gap-3 rounded-2xl border border-line bg-surface p-2.5 transition-shadow motion-safe:hover:shadow-card"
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
                    <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-bold text-accent tabular-nums">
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

      {/* Silent Cross-Store Discovery Rail */}
      {isLandingView && <DiscoveryFeedSection initialDrops={freshDrops} />}

      {/* Horizontal Verified Storefronts Rail */}
      {isLandingView && shops.length > 0 && (
        <section
          id="storefronts"
          aria-labelledby="storefronts-heading"
          className="mb-8"
        >
          <div className="mb-3 flex items-center justify-between">
            <h2
              id="storefronts-heading"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-ink"
            >
              <Store className="h-4 w-4 text-accent" aria-hidden="true" />
              {t("storefrontsTitle")}
            </h2>
            <span className="text-xs text-ink-3 tabular-nums">
              {shops.length} {t("storefrontsActive")}
            </span>
          </div>

          <div className="no-scrollbar -mx-3 flex snap-x scroll-px-3 gap-3 overflow-x-auto px-3 pb-1 sm:mx-0 sm:scroll-px-0 sm:px-0">
            {shops.slice(0, 16).map((shopItem) => {
              const recency = formatRecencyLabel(shopItem.lastActiveAt);
              return (
                <Link
                  key={shopItem.channel}
                  href={`/s/${shopItem.channel}`}
                  className="group flex w-60 shrink-0 snap-start items-center gap-3 rounded-2xl border border-line bg-surface p-3 transition-shadow motion-safe:hover:shadow-card"
                >
                  <div className="h-13 w-13 shrink-0 overflow-hidden rounded-xl bg-surface-2">
                    {shopItem.previewImage ? (
                      <img
                        src={shopItem.previewImage}
                        alt={shopItem.name}
                        width={52}
                        height={52}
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
                        className="truncate text-xs font-bold text-ink transition-colors group-hover:text-accent"
                        translate="no"
                      >
                        @{shopItem.channel}
                      </p>
                      <ArrowUpRight
                        className="h-3.5 w-3.5 shrink-0 text-ink-3 group-hover:text-accent"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-ink-2 tabular-nums">
                      {shopItem.availableCount} {t("headerAvailable")}
                      {recency ? ` · ${recency}` : ""}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] font-semibold text-ink tabular-nums">
                      {shopItem.minPriceETB !== null && shopItem.maxPriceETB !== null
                        ? `${shopItem.minPriceETB.toLocaleString("en-US")} – ${shopItem.maxPriceETB.toLocaleString("en-US")} ETB`
                        : t("checkTelegram")}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Alibaba 2-Pane Visual Category Mega-Menu Modal */}
      <CategoryMegaMenu
        open={megaOpen}
        initialCategory={megaCategory}
        onClose={() => setMegaOpen(false)}
        showcase={safeShowcase}
        mobileStats={mobileStats}
      />
    </>
  );
}
