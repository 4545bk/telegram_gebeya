import { CatalogBrowser, type InitialFilterState } from "@/components/CatalogBrowser";
import { HomeShowcase } from "@/components/HomeShowcase";
import { RetryButton } from "@/components/RetryButton";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import type { CatalogItem } from "@/lib/listings";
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

function selectFreshDrops(items: CatalogItem[], maxCount = 10): CatalogItem[] {
  const availableWithPhoto = items.filter(
    (item) => item.status === "available" && item.images.length > 0
  );
  const picked: CatalogItem[] = [];
  const pickedIds = new Set<string>();
  const seenCategories = new Set<string>();
  const seenShops = new Set<string>();

  // Pass 1: diversify across categories first so Fresh Drops showcases all verticals
  for (const item of availableWithPhoto) {
    if (picked.length >= maxCount) break;
    if (!seenCategories.has(item.category)) {
      seenCategories.add(item.category);
      seenShops.add(item.channel);
      pickedIds.add(item.id);
      picked.push(item);
    }
  }

  // Pass 2: diversify across shops
  for (const item of availableWithPhoto) {
    if (picked.length >= maxCount) break;
    if (!pickedIds.has(item.id) && !seenShops.has(item.channel)) {
      seenShops.add(item.channel);
      pickedIds.add(item.id);
      picked.push(item);
    }
  }

  // Pass 3: fill remaining slots with freshest items
  for (const item of availableWithPhoto) {
    if (picked.length >= maxCount) break;
    if (!pickedIds.has(item.id)) {
      pickedIds.add(item.id);
      picked.push(item);
    }
  }

  return picked;
}

interface HomePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const sp = await searchParams;
  const q = pickStr(sp.q).trim();
  const sector = pickStr(sp.sector).trim().toLowerCase() || "all";
  const mode = pickStr(sp.mode).trim() || "all";
  const category = pickStr(sp.category).trim().toLowerCase() || "all";
  const shop = pickStr(sp.shop).trim().toLowerCase() || "all";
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

  const initialSearch = await searchCatalog({
    q: q || undefined,
    sector,
    mode,
    category,
    shop,
    size,
    location,
    minPrice: minPrice ?? undefined,
    maxPrice: maxPrice ?? undefined,
    availableOnly,
    sort,
    page,
    limit: 24,
  });

  const { shops, facets, dataSource, dbError } = initialSearch;
  const availableCount = shops.reduce((sum, s) => sum + s.availableCount, 0);
  const aiCount = initialSearch.items.filter((i) => i.aiExtracted).length;
  const categoryCount = facets.categories.length;

  const isLandingView = !q && sector === "all" && category === "all" && shop === "all" && page === 1;
  const freshDrops = isLandingView ? selectFreshDrops(initialSearch.items, 10) : [];
  const priceDrops = isLandingView
    ? initialSearch.items
        .filter(
          (item) =>
            item.status === "available" &&
            typeof item.priceDropPercent === "number" &&
            item.priceDropPercent >= 3
        )
        .slice(0, 8)
    : [];

  const initialFilters: InitialFilterState = {
    q,
    sector,
    mode,
    category,
    shop,
    size,
    location,
    minPrice,
    maxPrice,
    availableOnly,
    sort,
    page,
  };

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <SiteHeader
        shopCount={shops.length}
        availableCount={availableCount}
        aiCount={aiCount > 0 ? facets.totalCatalogCount : 0}
        dataSource={dataSource}
      />

      <main
        id="main-content"
        className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10"
      >
        <HomeShowcase
          shops={shops}
          freshDrops={freshDrops}
          priceDrops={priceDrops}
          totalCatalogCount={facets.totalCatalogCount}
          categoryCount={categoryCount}
        />

        {/* Global Searchable Catalog */}
        {dbError ? (
          <div
            role="alert"
            className="rounded-2xl border border-danger/30 bg-danger-soft p-6 text-sm text-ink"
          >
            <h2 className="font-display text-lg font-semibold text-danger">
              Database connection issue
            </h2>
            <p className="mt-1.5 text-ink-2">
              Check your <code className="font-semibold text-ink">MONGODB_URI</code>{" "}
              and <code className="font-semibold text-ink">MONGODB_DB</code>{" "}
              environment variables and confirm Atlas Network Access allows{" "}
              <code className="font-semibold text-ink">0.0.0.0/0</code>.
            </p>
            <p className="mt-2 break-words font-mono text-xs text-danger">
              {dbError}
            </p>
            <div className="mt-4">
              <RetryButton />
            </div>
          </div>
        ) : facets.totalCatalogCount === 0 ? (
          <div className="rounded-2xl border border-dashed border-line-strong bg-surface p-10 text-center">
            <h2 className="font-display text-lg font-semibold text-ink">
              No synced listings found yet
            </h2>
            <p className="mt-2 text-sm text-ink-2">
              Run{" "}
              <code className="rounded bg-surface-2 px-2 py-0.5 font-semibold text-ink">
                bun run index.ts
              </code>{" "}
              inside{" "}
              <code className="rounded bg-surface-2 px-2 py-0.5 font-semibold text-ink">
                bondasync-ingest/
              </code>{" "}
              and refresh this page.
            </p>
          </div>
        ) : (
          <CatalogBrowser
            initialSearch={initialSearch}
            initialFilters={initialFilters}
            showShopFilter
          />
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
