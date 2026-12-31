import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, PlusCircle } from "lucide-react";
import { CatalogBrowser, type InitialFilterState } from "@/components/CatalogBrowser";
import { CATEGORY_META, formatETB } from "@/components/categories";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import type { Category } from "@/lib/listings";
import { searchCatalog } from "@/lib/search";

export const dynamic = "force-dynamic";

const ALL_CATEGORIES = Object.keys(CATEGORY_META) as Category[];
const SEO_CATEGORIES: Category[] = ALL_CATEGORIES.filter((c) => c !== "other");

interface CategoryPageProps {
  params: Promise<{ category: string }>;
}

function parseCategoryParam(raw: string): Category | null {
  const clean = decodeURIComponent(raw).trim().toLowerCase() as Category;
  return ALL_CATEGORIES.includes(clean) ? clean : null;
}

export async function generateMetadata({
  params,
}: CategoryPageProps): Promise<Metadata> {
  const { category: rawCategory } = await params;
  const cat = parseCategoryParam(rawCategory);
  if (!cat) {
    return { title: "Category Not Found — HuluTera" };
  }

  const meta = CATEGORY_META[cat];
  const title = `${meta.label} (${meta.am}) in Ethiopia — Compare ETB Prices | HuluTera`;
  const description = `Browse live ${meta.label.toLowerCase()} from verified Ethiopian Telegram shops across Addis Ababa, Hawassa, Adama, Harar, and Bahir Dar. Filter by ETB price, size, and availability on HuluTera.`;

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

export default async function CategoryLandingPage({ params }: CategoryPageProps) {
  const { category: rawCategory } = await params;
  const cat = parseCategoryParam(rawCategory);
  if (!cat) notFound();

  const meta = CATEGORY_META[cat];
  const Icon = meta.icon;

  const initialSearch = await searchCatalog({
    category: cat,
    limit: 24,
    page: 1,
    sort: "newest",
  });

  const priced = initialSearch.items
    .map((i) => i.priceETB)
    .filter((p): p is number => typeof p === "number" && p > 0)
    .sort((a, b) => a - b);
  const minPrice = priced.length > 0 ? priced[0]! : null;
  const medianPrice =
    priced.length > 0 ? priced[Math.floor(priced.length / 2)]! : null;

  const initialFilters: InitialFilterState = {
    q: "",
    sector: "all",
    mode: "all",
    category: cat,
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
            Back to HuluTera
          </Link>

          <div className="mt-2 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{meta.am}</span>
              </div>
              <h1 className="mt-2.5 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                {meta.label} in Ethiopia
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-ink-2 tabular-nums">
                <strong className="font-semibold text-ink">
                  {initialSearch.total.toLocaleString("en-US")}
                </strong>{" "}
                live listings synced from public Ethiopian Telegram shops
                {minPrice !== null && (
                  <>
                    {" "}
                    · Starting from{" "}
                    <strong className="font-semibold text-ink">
                      {formatETB(minPrice)}
                    </strong>
                  </>
                )}
                {medianPrice !== null && (
                  <>
                    {" "}
                    · Typical price{" "}
                    <strong className="font-semibold text-ink">
                      {formatETB(medianPrice)}
                    </strong>
                  </>
                )}
              </p>
            </div>

            <Link
              href="/submit"
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-accent px-5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              <span>List your {meta.label.toLowerCase()} shop</span>
            </Link>
          </div>

          <div className="no-scrollbar mt-4 flex items-center gap-1.5 overflow-x-auto pb-1">
            {SEO_CATEGORIES.map((entry) => {
              const entryMeta = CATEGORY_META[entry];
              const active = entry === cat;
              return (
                <Link
                  key={entry}
                  href={`/c/${entry}`}
                  className={`inline-flex min-h-9 shrink-0 items-center rounded-full border px-3 text-xs font-semibold transition-colors ${
                    active
                      ? "border-accent bg-accent text-accent-ink"
                      : "border-line bg-surface-2 text-ink-2 hover:border-line-strong hover:text-ink"
                  }`}
                >
                  {entryMeta.label}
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
