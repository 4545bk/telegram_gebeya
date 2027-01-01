"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Clock,
  ExternalLink,
  MapPin,
  PlusCircle,
  Search,
  ShieldCheck,
  Store,
  Zap,
} from "lucide-react";
import { detectEthiopianCity, ETHIOPIAN_CITIES } from "@/lib/cities";
import { getCategoryLabel } from "@/lib/i18n";
import type { Category, ShopSummary } from "@/lib/listings";
import { openExternal } from "@/lib/telegram";
import { CATEGORY_META, formatRecencyLabel } from "./categories";
import { useLanguage } from "./LanguageProvider";

interface ShopDirectoryClientProps {
  shops: ShopSummary[];
  shopCategories: Record<string, Category[]>;
}

type ShopSort = "available" | "trust" | "recent" | "total";

export function ShopDirectoryClient({
  shops,
  shopCategories,
}: ShopDirectoryClientProps) {
  const { locale } = useLanguage();
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("all");
  const [category, setCategory] = useState<string>("all");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<ShopSort>("available");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^@+/, "");

    return shops
      .filter((shop) => {
        if (verifiedOnly && !shop.claimed && !shop.botConnected) return false;
        if (q) {
          const hay = `${shop.channel} ${shop.name} ${shop.bio ?? ""} ${shop.location ?? ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (city !== "all") {
          const shopCity = detectEthiopianCity(
            `${shop.location ?? ""} ${shop.name} ${shop.bio ?? ""} ${shop.channel.replace(/[_-]+/g, " ")}`
          );
          if (shopCity !== city) return false;
        }
        if (category !== "all") {
          const cats = shopCategories[shop.channel] ?? [];
          if (!cats.includes(category as Category)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const featDiff = Number(b.featured) - Number(a.featured);
        if (featDiff !== 0) return featDiff;
        if (sortBy === "trust") {
          return (b.trustScore ?? 0) - (a.trustScore ?? 0) || b.availableCount - a.availableCount;
        }
        if (sortBy === "recent") {
          const tA = a.lastActiveAt ? Date.parse(a.lastActiveAt) : 0;
          const tB = b.lastActiveAt ? Date.parse(b.lastActiveAt) : 0;
          return tB - tA;
        }
        if (sortBy === "total") {
          return b.totalCount - a.totalCount;
        }
        return b.availableCount - a.availableCount;
      });
  }, [shops, shopCategories, query, city, category, verifiedOnly, sortBy]);

  const categoriesList = (Object.keys(CATEGORY_META) as Category[]).filter(
    (c) => c !== "other"
  );

  return (
    <div className="space-y-6">
      {/* Filter Controls */}
      <div className="rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                locale === "am"
                  ? "ሱቅ ወይም @ቻናል ይፈልጉ…"
                  : "Search @channel, shop name, or bio…"
              }
              aria-label="Search Ethiopian Telegram shops"
              className="min-h-11 w-full rounded-xl border border-line bg-surface-2 pl-10 pr-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              aria-label="Filter shops by city"
              className="min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3 text-sm text-ink focus:border-accent focus:bg-surface focus:outline-none"
            >
              <option value="all">
                {locale === "am" ? "ሁሉም ከተሞች" : "All Ethiopian cities"}
              </option>
              {ETHIOPIAN_CITIES.map((c) => (
                <option key={c.slug} value={c.name}>
                  {locale === "am" ? `${c.am} (${c.name})` : c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Filter shops by category"
              className="min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3 text-sm text-ink focus:border-accent focus:bg-surface focus:outline-none"
            >
              <option value="all">
                {locale === "am" ? "ሁሉም ምድቦች" : "All categories"}
              </option>
              {categoriesList.map((cat) => (
                <option key={cat} value={cat}>
                  {getCategoryLabel(cat, locale)}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as ShopSort)}
              aria-label="Sort shops"
              className="min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3 text-sm text-ink focus:border-accent focus:bg-surface focus:outline-none"
            >
              <option value="available">
                {locale === "am" ? "ብዙ ንቁ እቃ ያላቸው" : "Most active stock"}
              </option>
              <option value="trust">
                {locale === "am" ? "ከፍተኛ እምነት" : "Highest trust"}
              </option>
              <option value="recent">
                {locale === "am" ? "በቅርቡ ንቁ የሆኑ" : "Recently active"}
              </option>
              <option value="total">
                {locale === "am" ? "ጠቅላላ ብዙ ፖስቶች" : "Most total posts"}
              </option>
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-3 text-xs">
          <p className="text-ink-2 tabular-nums">
            {locale === "am" ? (
              <>
                ከ {shops.length} የኢትዮጵያ ቴሌግራም ሱቆች{" "}
                <strong className="font-semibold text-ink">{filtered.length}</strong>{" "}
                እየታዩ ነው
              </>
            ) : (
              <>
                Showing{" "}
                <strong className="font-semibold text-ink">{filtered.length}</strong>{" "}
                of {shops.length} synced Ethiopian Telegram shops
              </>
            )}
          </p>

          <button
            type="button"
            role="switch"
            aria-checked={verifiedOnly}
            onClick={() => setVerifiedOnly((v) => !v)}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 font-semibold transition-colors ${
              verifiedOnly
                ? "border-accent bg-accent-soft text-accent"
                : "border-line bg-surface-2 text-ink-2 hover:text-ink"
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {locale === "am"
                ? "የተረጋገጡ / ፈጣን ቦት ብቻ"
                : "Verified / Instant Bot only"}
            </span>
          </button>
        </div>
      </div>

      {/* Shop Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-14 text-center">
          <p className="font-display text-lg font-semibold text-ink">
            {locale === "am"
              ? "ከዚህ ማጣሪያ ጋር የሚመሳሰል ሱቅ የለም"
              : "No shops match these filters yet"}
          </p>
          <p className="mt-1.5 text-sm text-ink-2">
            {locale === "am"
              ? "በዚህ ከተማ ወይም ምድብ የኢትዮጵያ ቴሌግራም ሱቅ ያውቃሉ? በነጻ ያስገቡት!"
              : "Know an Ethiopian Telegram channel in this city or category? Add it for free!"}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <Link
              href="/submit"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-accent px-5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              <span>
                {locale === "am" ? "የቴሌግራም ቻናል ያስገቡ" : "Add a Telegram Channel"}
              </span>
            </Link>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setCity("all");
                setCategory("all");
                setVerifiedOnly(false);
              }}
              className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface-2 px-4 text-xs font-semibold text-ink hover:border-line-strong"
            >
              {locale === "am" ? "ማጣሪያ አጽዳ" : "Reset filters"}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((shop) => {
            const recency = formatRecencyLabel(shop.lastActiveAt);
            const topCats = (shopCategories[shop.channel] ?? []).slice(0, 3);
            return (
              <article
                key={shop.channel}
                className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-line-strong"
              >
                <div>
                  <div className="flex items-start gap-3">
                    <Link
                      href={`/s/${encodeURIComponent(shop.channel)}`}
                      className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-line bg-surface-2"
                    >
                      {shop.previewImage ? (
                        <img
                          src={shop.previewImage}
                          alt={shop.name}
                          width={56}
                          height={56}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-sm font-bold uppercase text-ink-2">
                          {shop.channel.slice(0, 2)}
                        </div>
                      )}
                    </Link>

                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/s/${encodeURIComponent(shop.channel)}`}
                        className="block truncate font-display text-base font-bold text-ink hover:text-accent"
                        translate="no"
                      >
                        @{shop.channel}
                      </Link>
                      {shop.name && shop.name.toLowerCase() !== `@${shop.channel}` && (
                        <p className="truncate text-xs text-ink-2">{shop.name}</p>
                      )}
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {shop.claimed && (
                          <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[10px] font-semibold text-gold">
                            {locale === "am" ? "የተረጋገጠ" : "Verified"}
                          </span>
                        )}
                        {shop.botConnected && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent">
                            <Zap className="h-2.5 w-2.5" aria-hidden="true" />
                            {locale === "am" ? "ፈጣን" : "Instant"}
                          </span>
                        )}
                        {typeof shop.trustScore === "number" && (
                          <span className="inline-flex items-center gap-0.5 rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-ink">
                            <ShieldCheck className="h-2.5 w-2.5 text-accent" aria-hidden="true" />
                            {shop.trustScore}/100
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {shop.bio && (
                    <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-ink-2">
                      {shop.bio}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-2 tabular-nums">
                    <span className="font-semibold text-ink">
                      {shop.availableCount}{" "}
                      {locale === "am" ? "ንቁ እቃዎች" : "available"}
                    </span>
                    {shop.minPriceETB !== null && shop.maxPriceETB !== null && (
                      <span>
                        {shop.minPriceETB.toLocaleString("en-US")}–
                        {shop.maxPriceETB.toLocaleString("en-US")} ETB
                      </span>
                    )}
                    {shop.location && (
                      <span className="inline-flex items-center gap-0.5">
                        <MapPin className="h-3 w-3 text-accent" aria-hidden="true" />
                        {shop.location}
                      </span>
                    )}
                    {recency && (
                      <span className="inline-flex items-center gap-0.5 text-ink-3">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {recency}
                      </span>
                    )}
                  </div>

                  {topCats.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {topCats.map((cat) => (
                        <span
                          key={cat}
                          className="rounded-md bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-ink-2"
                        >
                          {getCategoryLabel(cat, locale)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-line/70 pt-3">
                  <Link
                    href={`/s/${encodeURIComponent(shop.channel)}`}
                    className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-accent px-3.5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
                  >
                    <Store className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{locale === "am" ? "ሱቁን ክፈት" : "Open Storefront"}</span>
                  </Link>
                  <a
                    href={`https://t.me/${shop.channel}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      e.preventDefault();
                      openExternal(`https://t.me/${shop.channel}`);
                    }}
                    aria-label={`Open @${shop.channel} on Telegram`}
                    className="inline-flex min-h-10 items-center justify-center gap-1 rounded-full border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
                  >
                    <span>{locale === "am" ? "ቴሌግራም" : "Telegram"}</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
