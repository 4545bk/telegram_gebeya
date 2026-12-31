import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MapPin, PlusCircle } from "lucide-react";
import { CatalogBrowser, type InitialFilterState } from "@/components/CatalogBrowser";
import { CATEGORY_META } from "@/components/categories";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { ETHIOPIAN_CITIES } from "@/lib/cities";
import type { Category } from "@/lib/listings";
import { searchCatalog } from "@/lib/search";

export const dynamic = "force-dynamic";

interface CityPageProps {
  params: Promise<{ slug: string }>;
}

function findCityBySlug(slug: string) {
  const clean = decodeURIComponent(slug).trim().toLowerCase();
  return ETHIOPIAN_CITIES.find((c) => c.slug === clean) ?? null;
}

export async function generateMetadata({
  params,
}: CityPageProps): Promise<Metadata> {
  const { slug } = await params;
  const city = findCityBySlug(slug);
  if (!city) {
    return { title: "City Not Found — HuluTera" };
  }

  const title = `${city.name} (${city.am}) Telegram Shops & Marketplace — HuluTera`;
  const description = `Search phones, laptops, cars, fashion, bonda, furniture, and jobs in ${city.name} (${city.am}), Ethiopia. Local ${city.name} Telegram shops shown first on HuluTera.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
    },
  };
}

export default async function CityLandingPage({ params }: CityPageProps) {
  const { slug } = await params;
  const city = findCityBySlug(slug);
  if (!city) notFound();

  const initialSearch = await searchCatalog({
    city: city.name,
    limit: 24,
    page: 1,
    sort: "newest",
  });

  const localCount =
    initialSearch.facets.cities.find((c) => c.value === city.name)?.count ?? 0;

  const initialFilters: InitialFilterState = {
    q: "",
    sector: "all",
    mode: "all",
    category: "all",
    shop: "all",
    size: "all",
    location: "all",
    minPrice: null,
    maxPrice: null,
    availableOnly: false,
    sort: "newest",
    page: 1,
  };

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <SiteHeader />

      <section className="border-b border-line bg-surface">
        <div className="mx-auto max-w-[1680px] px-4 py-5 sm:px-6 sm:py-7">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-ink-2 transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to All Ethiopia
          </Link>

          <div className="mt-2 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {city.region} · {city.am}
                </span>
              </div>
              <h1 className="mt-2.5 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                {city.name} Telegram Marketplace
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-ink-2">
                {localCount > 0
                  ? `${localCount} local ${city.name} listings prioritized first, followed by national Ethiopian shops shipping to ${city.name}.`
                  : `Showing national Ethiopian Telegram shops shipping to ${city.name}. Know a local ${city.name} Telegram channel? Add it for free!`}
              </p>
            </div>

            <Link
              href="/submit"
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-accent px-5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              <span>Add a {city.name} channel</span>
            </Link>
          </div>

          <div className="no-scrollbar mt-4 flex items-center gap-1.5 overflow-x-auto pb-1">
            {ETHIOPIAN_CITIES.map((entry) => {
              const active = entry.slug === city.slug;
              return (
                <Link
                  key={entry.slug}
                  href={`/city/${entry.slug}`}
                  className={`inline-flex min-h-9 shrink-0 items-center rounded-full border px-3 text-xs font-semibold transition-colors ${
                    active
                      ? "border-accent bg-accent text-accent-ink"
                      : "border-line bg-surface-2 text-ink-2 hover:border-line-strong hover:text-ink"
                  }`}
                >
                  {entry.name}
                </Link>
              );
            })}
          </div>

          <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto pb-1">
            {(Object.keys(CATEGORY_META) as Category[])
              .filter((c) => c !== "other")
              .map((cat) => (
                <Link
                  key={cat}
                  href={`/city/${city.slug}/${cat}`}
                  className="inline-flex min-h-8 shrink-0 items-center rounded-full border border-line bg-canvas px-3 text-[11px] font-medium text-ink-2 transition-colors hover:border-accent/40 hover:text-accent"
                >
                  {CATEGORY_META[cat].label} in {city.name}
                </Link>
              ))}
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
