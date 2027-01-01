import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock, ExternalLink, MapPin, Megaphone, Phone, ShieldCheck, Truck, Zap } from "lucide-react";
import { AnalyticsBeacon } from "@/components/AnalyticsBeacon";
import { CatalogBrowser, type InitialFilterState } from "@/components/CatalogBrowser";
import { formatRecencyLabel } from "@/components/categories";
import { FollowButton } from "@/components/FollowButton";
import { ShopHeaderActions } from "@/components/ShopClaimModal";
import { ShopMobileActionBar } from "@/components/ShopMobileActionBar";
import { ShopOwnerClaimStrip } from "@/components/ShopOwnerClaimStrip";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { getShopInsights } from "@/lib/analytics";
import { loadCatalog } from "@/lib/listings";
import { CANONICAL_SITE_URL } from "@/lib/product-schema";
import { searchCatalog, type SortMode } from "@/lib/search";

export const dynamic = "force-dynamic";

const VALID_SORTS = new Set<SortMode>([
  "relevance",
  "newest",
  "price_asc",
  "price_desc",
  "popular",
]);

function pickStr(val: string | string[] | undefined): string {
  return Array.isArray(val) ? (val[0] ?? "") : (val ?? "");
}

interface ShopPageProps {
  params: Promise<{ shop: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({
  params,
}: ShopPageProps): Promise<Metadata> {
  const { shop } = await params;
  const normalizedShop = decodeURIComponent(shop).toLowerCase();
  const { shops } = await loadCatalog(normalizedShop);
  const summary = shops[0];

  if (!summary) {
    return {
      title: `@${normalizedShop} — HuluTera Storefront`,
    };
  }

  const priceRange =
    summary.minPriceETB !== null && summary.maxPriceETB !== null
      ? ` · ${summary.minPriceETB.toLocaleString("en-US")}–${summary.maxPriceETB.toLocaleString("en-US")} ETB`
      : "";
  const title = `@${summary.channel} — Shop on HuluTera`;
  const description = `Browse ${summary.availableCount} available items from @${summary.channel}${priceRange}. Filter by price, category, and size on HuluTera.`;
  const canonicalUrl = `${CANONICAL_SITE_URL}/s/${encodeURIComponent(summary.channel)}`;
  const ogImage =
    summary.previewImage ||
    `${CANONICAL_SITE_URL}/s/${encodeURIComponent(summary.channel)}/opengraph-image`;

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: "HuluTera (ሁሉ ተራ)",
      locale: "en_US",
      alternateLocale: ["am_ET"],
      type: "website",
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: `${summary.name} (@${summary.channel}) on HuluTera`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
  };
}

export default async function ShopStorefrontPage({
  params,
  searchParams,
}: ShopPageProps) {
  const { shop } = await params;
  const normalizedShop = decodeURIComponent(shop).toLowerCase();
  const sp = await searchParams;

  const q = pickStr(sp.q).trim();
  const category = pickStr(sp.category).trim().toLowerCase() || "all";
  const size = pickStr(sp.size).trim() || "all";
  const location = pickStr(sp.location).trim() || "all";
  const rawMinPrice = pickStr(sp.minPrice);
  const parsedMinPrice = rawMinPrice ? Number(rawMinPrice) : Number.NaN;
  const minPrice = Number.isFinite(parsedMinPrice) ? parsedMinPrice : null;
  const rawMaxPrice = pickStr(sp.maxPrice);
  const parsedMaxPrice = rawMaxPrice ? Number(rawMaxPrice) : Number.NaN;
  const maxPrice = Number.isFinite(parsedMaxPrice) ? parsedMaxPrice : null;
  const rawPage = pickStr(sp.page);
  const parsedPage = rawPage ? Number.parseInt(rawPage, 10) : 1;
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;
  const availableOnly =
    pickStr(sp.available) === "1" || pickStr(sp.availableOnly) === "true";
  const rawSort = pickStr(sp.sort) as SortMode;
  const sort: SortMode = VALID_SORTS.has(rawSort)
    ? rawSort
    : q
      ? "relevance"
      : "newest";

  const [initialSearch, shopInsights] = await Promise.all([
    searchCatalog({
      q: q || undefined,
      category,
      shop: normalizedShop,
      size,
      location,
      minPrice: minPrice ?? undefined,
      maxPrice: maxPrice ?? undefined,
      availableOnly,
      sort,
      page,
      limit: 24,
    }),
    getShopInsights(normalizedShop, 7).catch(() => null),
  ]);

  const summary = initialSearch.shops[0];
  const views7d =
    (shopInsights?.last7Days.shopViews ?? 0) +
    (shopInsights?.last7Days.productViews ?? 0);
  const clicks7d = shopInsights?.last7Days.telegramClicks ?? 0;

  if (initialSearch.facets.totalCatalogCount === 0 || !summary) {
    notFound();
  }

  const initialFilters: InitialFilterState = {
    q,
    category,
    shop: normalizedShop,
    size,
    location,
    minPrice,
    maxPrice,
    availableOnly,
    sort,
    page,
  };

  const recencyLabel = formatRecencyLabel(summary.lastActiveAt);

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <AnalyticsBeacon type="shop_view" channel={summary.channel} />
      <SiteHeader compact />

      {/* Storefront Profile Banner */}
      <section aria-label="Storefront profile" className="border-b border-line bg-surface">
        {summary.announcement && (
          <div className="border-b border-accent/20 bg-accent-soft/70">
            <div className="mx-auto flex max-w-[1680px] items-center gap-2 px-4 py-2 text-xs font-medium text-accent sm:px-6">
              <Megaphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <p className="min-w-0 truncate">{summary.announcement}</p>
            </div>
          </div>
        )}
        <div className="mx-auto max-w-[1680px] px-4 py-4 sm:px-6 sm:py-6">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-ink-2 transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to HuluTera
          </Link>

          <div className="mt-2 flex flex-col justify-between gap-5 md:flex-row md:items-center">
            <div className="flex items-start gap-4 sm:items-center">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-line bg-surface-2">
                {summary.previewImage ? (
                  <img
                    src={summary.previewImage}
                    alt={summary.name}
                    width={64}
                    height={64}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-lg font-bold uppercase text-ink-2">
                    {summary.channel.slice(0, 2)}
                  </div>
                )}
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1
                    className="truncate font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
                    translate="no"
                  >
                    @{summary.channel}
                  </h1>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      summary.claimed
                        ? "bg-gold-soft text-gold"
                        : "bg-accent-soft text-accent"
                    }`}
                  >
                    {summary.claimed ? "Verified merchant" : "Auto-synced storefront"}
                  </span>
                  {summary.botConnected && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">
                      <Zap className="h-3 w-3" aria-hidden="true" />
                      Instant Bot Sync
                    </span>
                  )}
                  {typeof summary.trustScore === "number" && (
                    <span
                      title="Computed from channel consistency, verification, and low spam reports"
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                        summary.trustTier === "caution"
                          ? "bg-danger-soft text-danger"
                          : "border border-line bg-surface-2 text-ink"
                      }`}
                    >
                      <ShieldCheck
                        className={`h-3 w-3 ${
                          summary.trustTier === "caution" ? "text-danger" : "text-accent"
                        }`}
                        aria-hidden="true"
                      />
                      {summary.trustLabel ?? "Trust"} · {summary.trustScore}/100
                    </span>
                  )}
                  {recencyLabel && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-xs font-medium text-ink-2">
                      <Clock className="h-3 w-3 text-accent" aria-hidden="true" />
                      {recencyLabel}
                    </span>
                  )}
                </div>

                {summary.bio && (
                  <p className="mt-1 line-clamp-2 max-w-xl text-xs leading-relaxed text-ink-2">
                    {summary.bio}
                  </p>
                )}

                {(summary.location || summary.businessHours || summary.deliveryNote) && (
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2">
                    {summary.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                        {summary.location}
                      </span>
                    )}
                    {summary.businessHours && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                        {summary.businessHours}
                      </span>
                    )}
                    {summary.deliveryNote && (
                      <span className="inline-flex items-center gap-1">
                        <Truck className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                        {summary.deliveryNote}
                      </span>
                    )}
                  </div>
                )}

                <p className="mt-1.5 text-sm text-ink-2 tabular-nums">
                  <strong className="font-semibold text-ink">
                    {summary.availableCount}
                  </strong>{" "}
                  available · {summary.soldCount} sold
                  {summary.minPriceETB !== null && summary.maxPriceETB !== null && (
                    <>
                      {" "}
                      ·{" "}
                      <strong className="font-semibold text-ink">
                        {summary.minPriceETB.toLocaleString("en-US")} –{" "}
                        {summary.maxPriceETB.toLocaleString("en-US")} ETB
                      </strong>
                    </>
                  )}
                </p>
              </div>
            </div>

            {/* Mobile TikTok-Bio Quick Action Strip (< 768px) */}
            <div className="flex flex-wrap items-center gap-2 md:hidden">
              <a
                href={`https://t.me/${summary.channel}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-brand px-4 text-xs font-bold text-accent-ink transition-colors hover:bg-accent-hover"
              >
                <span>Message @{summary.channel}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </a>
              {summary.phone && (
                <a
                  href={`tel:${summary.phone.replace(/\s+/g, "")}`}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3.5 text-xs font-semibold text-ink"
                >
                  <Phone className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  <span>Call</span>
                </a>
              )}
              <FollowButton channel={summary.channel} compact />
            </div>

            {/* Desktop Action Buttons (>= 768px — untouched) */}
            <div className="hidden flex-wrap items-center gap-2 md:flex">
              {summary.phone && (
                <a
                  href={`tel:${summary.phone.replace(/\s+/g, "")}`}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3.5 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
                >
                  <Phone className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  <span className="tabular-nums">{summary.phone}</span>
                </a>
              )}
              <FollowButton channel={summary.channel} />
              <ShopHeaderActions channel={summary.channel} />
            </div>
          </div>
        </div>
        {!summary.claimed && (
          <ShopOwnerClaimStrip
            channel={summary.channel}
            views7d={views7d}
            clicks7d={clicks7d}
          />
        )}
      </section>

      <main
        id="main-content"
        className="mx-auto max-w-[1680px] px-3 pb-28 pt-5 sm:px-6 md:pb-10"
      >
        <CatalogBrowser
          initialSearch={initialSearch}
          initialFilters={initialFilters}
          showShopFilter={false}
          lockedShop={normalizedShop}
        />
      </main>

      <SiteFooter note="Storefront powered by HuluTera. Direct checkout happens with the merchant on Telegram." />

      <ShopMobileActionBar channel={summary.channel} />
    </div>
  );
}
