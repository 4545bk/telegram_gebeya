import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Briefcase, Flame, TrendingDown } from "lucide-react";
import { DigestShareBar } from "@/components/DigestShareBar";
import { JobListCard } from "@/components/JobListCard";
import { ProductCard } from "@/components/ProductCard";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { generateDiscoveryFeed } from "@/lib/feed";
import { loadCatalog } from "@/lib/listings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Addis Daily Digest — Trending Deals, Shops & Jobs | Telegram Gebeya",
  description:
    "Today's top below-market deals, most-viewed Telegram listings, and latest Ethiopian jobs & scholarships — curated daily on Telegram Gebeya.",
  openGraph: {
    title: "Addis Daily Digest — Telegram Gebeya",
    description:
      "Today's best deals, trending finds, and latest jobs across Ethiopian Telegram channels.",
    type: "website",
  },
};

export default async function TrendingDigestPage() {
  const [catalog, trendingFeed] = await Promise.all([
    loadCatalog(),
    generateDiscoveryFeed("trending", null, 12),
  ]);

  const greatDeals = catalog.items
    .filter(
      (i) =>
        i.status === "available" &&
        i.images.length > 0 &&
        ((i.dealPercentBelowMedian ?? 0) >= 15 || (i.priceDropPercent ?? 0) >= 3)
    )
    .sort(
      (a, b) =>
        (b.priceDropPercent ?? b.dealPercentBelowMedian ?? 0) -
        (a.priceDropPercent ?? a.dealPercentBelowMedian ?? 0)
    )
    .slice(0, 8);

  const latestJobs = catalog.items
    .filter(
      (i) =>
        i.status === "available" &&
        (i.postType === "job" || i.postType === "opportunity")
    )
    .slice(0, 8);

  const trendingVisual = trendingFeed.items
    .map((f) => f.item)
    .filter((i) => i.images.length > 0)
    .slice(0, 8);

  const todayLabel = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Addis_Ababa",
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <SiteHeader compact />

      <main
        id="main-content"
        className="mx-auto max-w-7xl px-3 py-5 sm:px-6 sm:py-8"
      >
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-ink-2 transition-colors hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Telegram Gebeya
        </Link>

        {/* Deals Blue Gradient Banner */}
        <section className="mb-8 mt-2 rounded-2xl bg-gradient-to-r from-promo-from to-promo-to p-5 text-accent-ink sm:p-7">
          <p className="text-xs font-semibold opacity-90">
            Addis Daily Digest · {todayLabel}
          </p>
          <h1 className="mt-1.5 max-w-3xl text-balance font-display text-2xl font-bold leading-tight tracking-tight sm:text-4xl">
            Today&apos;s best deals, trending finds &amp; live jobs.
          </h1>
          <p className="mt-2 max-w-2xl text-xs leading-relaxed opacity-90 sm:text-sm">
            Curated automatically from {catalog.shops.length} active Ethiopian
            Telegram channels — share today&apos;s digest with friends or groups.
          </p>

          <div className="mt-4">
            <DigestShareBar
              dealCount={greatDeals.length}
              jobCount={latestJobs.length}
              trendingCount={trendingVisual.length}
            />
          </div>
        </section>

        {/* Below-Market Great Deals */}
        {greatDeals.length > 0 && (
          <section aria-labelledby="deals-heading" className="mb-12">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2
                  id="deals-heading"
                  className="inline-flex items-center gap-2 font-display text-xl font-semibold text-ink sm:text-2xl"
                >
                  <TrendingDown className="h-5 w-5 text-accent" aria-hidden="true" />
                  Below Addis market average
                </h2>
                <p className="mt-0.5 text-xs text-ink-2">
                  Verified items priced 15%–65% below their live category median.
                </p>
              </div>
              <Link
                href="/?sort=price_asc&available=1"
                className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-accent hover:underline"
              >
                Browse all
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-x-2.5 gap-y-4 sm:grid-cols-3 sm:gap-3 xl:grid-cols-4 2xl:grid-cols-5">
              {greatDeals.map((item) => (
                <ProductCard
                  key={item.id}
                  item={item}
                  isSold={false}
                  showShopLink
                />
              ))}
            </div>
          </section>
        )}

        {/* Trending Across Addis */}
        {trendingVisual.length > 0 && (
          <section aria-labelledby="trending-heading" className="mb-12">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2
                  id="trending-heading"
                  className="inline-flex items-center gap-2 font-display text-xl font-semibold text-ink sm:text-2xl"
                >
                  <Flame className="h-5 w-5 text-gold" aria-hidden="true" />
                  Trending in Addis right now
                </h2>
                <p className="mt-0.5 text-xs text-ink-2">
                  Highest engagement velocity across shops, capped at 2 per channel.
                </p>
              </div>
              <Link
                href="/?sort=popular"
                className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-accent hover:underline"
              >
                Most viewed
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-x-2.5 gap-y-4 sm:grid-cols-3 sm:gap-3 xl:grid-cols-4 2xl:grid-cols-5">
              {trendingVisual.map((item) => (
                <ProductCard
                  key={item.id}
                  item={item}
                  isSold={false}
                  showShopLink
                />
              ))}
            </div>
          </section>
        )}

        {/* Latest Ethiopian Jobs & Scholarships */}
        {latestJobs.length > 0 && (
          <section aria-labelledby="jobs-digest-heading">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2
                  id="jobs-digest-heading"
                  className="inline-flex items-center gap-2 font-display text-xl font-semibold text-ink sm:text-2xl"
                >
                  <Briefcase className="h-5 w-5 text-accent" aria-hidden="true" />
                  Latest Ethiopian jobs &amp; scholarships
                </h2>
                <p className="mt-0.5 text-xs text-ink-2">
                  Fresh openings from @hahujobs, @freelance_ethio, @effoyjobs &amp; more.
                </p>
              </div>
              <Link
                href="/?sector=job"
                className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-accent hover:underline"
              >
                All jobs
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-3">
              {latestJobs.map((item) => (
                <JobListCard
                  key={item.id}
                  item={item}
                  isSold={false}
                  showShopLink
                />
              ))}
            </div>
          </section>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
