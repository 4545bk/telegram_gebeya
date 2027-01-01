import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MapPin, PlusCircle, Tag } from "lucide-react";
import { CatalogBrowser, type InitialFilterState } from "@/components/CatalogBrowser";
import { CATEGORY_META } from "@/components/categories";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { ETHIOPIAN_CITIES } from "@/lib/cities";
import type { Category } from "@/lib/listings";
import { getSeoBaseUrl } from "@/lib/seo-indexnow";
import { searchCatalog } from "@/lib/search";

export const revalidate = 60;

interface CityCategoryPageProps {
  params: Promise<{ slug: string; category: string }>;
}

const INDEXABLE_CATEGORIES = (Object.keys(CATEGORY_META) as Category[]).filter(
  (c) => c !== "other"
);

function findCity(slug: string) {
  const clean = decodeURIComponent(slug).trim().toLowerCase();
  return ETHIOPIAN_CITIES.find((c) => c.slug === clean) ?? null;
}

function findCategory(raw: string): Category | null {
  const clean = decodeURIComponent(raw).trim().toLowerCase();
  return (INDEXABLE_CATEGORIES as readonly string[]).includes(clean)
    ? (clean as Category)
    : null;
}

export async function generateMetadata({
  params,
}: CityCategoryPageProps): Promise<Metadata> {
  const { slug, category: rawCat } = await params;
  const city = findCity(slug);
  const category = findCategory(rawCat);
  if (!city || !category) {
    return { title: "Not Found — HuluTera" };
  }

  const meta = CATEGORY_META[category];
  const baseUrl = getSeoBaseUrl();
  const title = `${meta.label} in ${city.name} (${city.am}) — Live ETB Prices | HuluTera`;
  const description = `Compare ${meta.label.toLowerCase()} prices in ${city.name} (${city.am}), Ethiopia from verified Telegram shops. Filter by ETB price, condition, and live availability on HuluTera (ሁሉ ተራ).`;

  return {
    title,
    description,
    alternates: {
      canonical: `${baseUrl}/city/${city.slug}/${category}`,
    },
    openGraph: {
      title,
      description,
      url: `${baseUrl}/city/${city.slug}/${category}`,
      type: "website",
    },
  };
}

export default async function CityCategoryLandingPage({
  params,
}: CityCategoryPageProps) {
  const { slug, category: rawCat } = await params;
  const city = findCity(slug);
  const category = findCategory(rawCat);
  if (!city || !category) notFound();

  const meta = CATEGORY_META[category];
  const baseUrl = getSeoBaseUrl();

  const initialSearch = await searchCatalog({
    city: city.name,
    category,
    limit: 24,
    page: 1,
    sort: "newest",
  });

  const initialFilters: InitialFilterState = {
    q: "",
    sector: "all",
    mode: "all",
    category,
    shop: "all",
    size: "all",
    location: "all",
    minPrice: null,
    maxPrice: null,
    availableOnly: false,
    sort: "newest",
    page: 1,
  };

  const pricedValues = initialSearch.items
    .map((i) => i.priceETB)
    .filter((p): p is number => typeof p === "number" && p > 0)
    .sort((a, b) => a - b);
  const priceStats =
    pricedValues.length >= 2
      ? {
          min: pricedValues[0]!,
          median: pricedValues[Math.floor(pricedValues.length / 2)]!,
          max: pricedValues[pricedValues.length - 1]!,
        }
      : null;

  const structuredGraph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "HuluTera", item: baseUrl },
          {
            "@type": "ListItem",
            position: 2,
            name: city.name,
            item: `${baseUrl}/city/${city.slug}`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: `${meta.label} in ${city.name}`,
            item: `${baseUrl}/city/${city.slug}/${category}`,
          },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: `How much do ${meta.label.toLowerCase()} cost in ${city.name}, Ethiopia?`,
            acceptedAnswer: {
              "@type": "Answer",
              text: priceStats
                ? `Live ${meta.label.toLowerCase()} prices on HuluTera in ${city.name} currently range from ${priceStats.min.toLocaleString("en-US")} ETB to ${priceStats.max.toLocaleString("en-US")} ETB, with a median around ${priceStats.median.toLocaleString("en-US")} ETB across verified Telegram shops.`
                : `Compare real-time ETB prices for ${meta.label.toLowerCase()} in ${city.name} directly from verified Ethiopian Telegram channels on HuluTera.`,
            },
          },
          {
            "@type": "Question",
            name: `Can I buy ${meta.label.toLowerCase()} in ${city.name} with zero commission?`,
            acceptedAnswer: {
              "@type": "Answer",
              text: `Yes. HuluTera connects buyers directly to verified ${city.name} Telegram shop owners with zero middleman commission.`,
            },
          },
        ],
      },
    ],
  };

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredGraph) }}
      />
      <SiteHeader />

      <section className="border-b border-line bg-surface">
        <div className="mx-auto max-w-[1680px] px-4 py-5 sm:px-6 sm:py-7">
          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-ink-2">
            <Link
              href={`/city/${city.slug}`}
              className="inline-flex min-h-11 items-center gap-1.5 transition-colors hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              All {city.name}
            </Link>
            <span aria-hidden="true" className="text-ink-3">/</span>
            <Link
              href={`/c/${category}`}
              className="inline-flex min-h-11 items-center gap-1 transition-colors hover:text-accent"
            >
              <Tag className="h-3.5 w-3.5" aria-hidden="true" />
              All Ethiopia {meta.label}
            </Link>
          </div>

          <div className="mt-2 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {city.name} ({city.am}) · {meta.label}
                </span>
              </div>
              <h1 className="mt-2.5 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                {meta.label} for Sale in {city.name}
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-ink-2">
                {initialSearch.total > 0
                  ? `${initialSearch.total.toLocaleString("en-US")} verified ${meta.label.toLowerCase()} listings with ${city.name} shops prioritized first and direct zero-commission Telegram deals.`
                  : `Browse verified Ethiopian ${meta.label.toLowerCase()} Telegram shops delivering to ${city.name}.`}
              </p>
              {priceStats && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs tabular-nums">
                  <span className="rounded-full border border-line bg-surface-2 px-3 py-1 font-medium text-ink-2">
                    From{" "}
                    <strong className="font-semibold text-ink">
                      {priceStats.min.toLocaleString("en-US")} ETB
                    </strong>
                  </span>
                  <span className="rounded-full border border-line bg-surface-2 px-3 py-1 font-medium text-ink-2">
                    Median{" "}
                    <strong className="font-semibold text-ink">
                      {priceStats.median.toLocaleString("en-US")} ETB
                    </strong>
                  </span>
                  <span className="rounded-full border border-line bg-surface-2 px-3 py-1 font-medium text-ink-2">
                    Up to{" "}
                    <strong className="font-semibold text-ink">
                      {priceStats.max.toLocaleString("en-US")} ETB
                    </strong>
                  </span>
                </div>
              )}
            </div>

            <Link
              href="/submit"
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-accent px-5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              <span>Add a {city.name} shop</span>
            </Link>
          </div>

          {/* Sibling Category Links in this City */}
          <div className="no-scrollbar mt-4 flex items-center gap-1.5 overflow-x-auto pb-1">
            {INDEXABLE_CATEGORIES.map((cat) => {
              const active = cat === category;
              return (
                <Link
                  key={cat}
                  href={`/city/${city.slug}/${cat}`}
                  className={`inline-flex min-h-9 shrink-0 items-center rounded-full border px-3 text-xs font-semibold transition-colors ${
                    active
                      ? "border-accent bg-accent text-accent-ink"
                      : "border-line bg-surface-2 text-ink-2 hover:border-line-strong hover:text-ink"
                  }`}
                >
                  {CATEGORY_META[cat].label}
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <main
        id="main-content"
        className="mx-auto max-w-[1680px] px-3 pb-24 pt-5 sm:px-6 md:pb-10"
      >
        <CatalogBrowser
          initialSearch={initialSearch}
          initialFilters={initialFilters}
        />
      </main>

      <SiteFooter />
    </div>
  );
}
