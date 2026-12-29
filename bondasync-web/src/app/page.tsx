import Link from "next/link";
import { ArrowUpRight, Store } from "lucide-react";
import { CatalogBrowser, type InitialFilterState } from "@/components/CatalogBrowser";
import { RetryButton } from "@/components/RetryButton";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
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

interface HomePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const sp = await searchParams;
  const q = pickStr(sp.q).trim();
  const category = pickStr(sp.category).trim().toLowerCase() || "all";
  const shop = pickStr(sp.shop).trim().toLowerCase() || "all";
  const size = pickStr(sp.size).trim() || "all";
  const location = pickStr(sp.location).trim() || "all";
  const rawMaxPrice = pickStr(sp.maxPrice);
  const parsedMaxPrice = rawMaxPrice ? Number(rawMaxPrice) : Number.NaN;
  const maxPrice = Number.isFinite(parsedMaxPrice) ? parsedMaxPrice : null;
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
    category,
    shop,
    size,
    location,
    maxPrice: maxPrice ?? undefined,
    availableOnly,
    sort,
    cursor: 0,
    limit: 24,
  });

  const { shops, facets, dataSource, dbError } = initialSearch;
  const availableCount = shops.reduce((sum, s) => sum + s.availableCount, 0);
  const aiCount = initialSearch.items.filter((i) => i.aiExtracted).length;
  const categoryCount = facets.categories.length;

  const initialFilters: InitialFilterState = {
    q,
    category,
    shop,
    size,
    location,
    maxPrice,
    availableOnly,
    sort,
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
        {/* Editorial Hero */}
        <section className="mb-8 border-b border-line pb-7 sm:mb-10 sm:pb-8">
          <p className="text-xs font-semibold text-accent">
            Ethiopia&apos;s Telegram marketplace
          </p>
          <h1 className="mt-2 max-w-3xl text-balance font-display text-3xl font-semibold leading-[1.08] tracking-tight text-ink sm:text-5xl">
            Every Telegram shop in Ethiopia, one search.
          </h1>
          <p lang="am" className="mt-2.5 text-base font-medium text-ink-2 sm:text-lg">
            የኢትዮጵያ ቴሌግራም ሱቆች በአንድ ፍለጋ
          </p>
          <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-ink-2 sm:text-base">
            Phones, electronics, fashion, shoes, furniture, beauty, and cars synced
            automatically from public channels with clean prices, sizes, and live
            availability.
          </p>

          <dl className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-5 text-sm">
            <div>
              <dt className="text-xs text-ink-3">Shops</dt>
              <dd className="mt-0.5 font-display text-xl font-semibold text-ink tabular-nums">
                {shops.length}
              </dd>
            </div>
            <div aria-hidden="true" className="h-8 w-px bg-line" />
            <div>
              <dt className="text-xs text-ink-3">Live listings</dt>
              <dd className="mt-0.5 font-display text-xl font-semibold text-ink tabular-nums">
                {facets.totalCatalogCount}
              </dd>
            </div>
            <div aria-hidden="true" className="h-8 w-px bg-line" />
            <div>
              <dt className="text-xs text-ink-3">Categories</dt>
              <dd className="mt-0.5 font-display text-xl font-semibold text-ink tabular-nums">
                {categoryCount}
              </dd>
            </div>
          </dl>
        </section>

        {/* Horizontal Storefront Rail */}
        {shops.length > 0 && (
          <section aria-labelledby="storefronts-heading" className="mb-8 sm:mb-10">
            <div className="mb-3 flex items-center justify-between">
              <h2
                id="storefronts-heading"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-2"
              >
                <Store className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                Storefronts
              </h2>
              <span className="text-xs text-ink-3 tabular-nums">
                {shops.length} active
              </span>
            </div>

            <div className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:scroll-px-0 sm:px-0">
              {shops.map((shopItem) => (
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
                    <p className="mt-0.5 text-xs text-ink-2 tabular-nums">
                      {shopItem.availableCount} available · {shopItem.soldCount} sold
                    </p>
                    <p className="mt-0.5 truncate text-[11px] font-semibold text-ink tabular-nums">
                      {shopItem.minPriceETB !== null && shopItem.maxPriceETB !== null
                        ? shopItem.minPriceETB === shopItem.maxPriceETB
                          ? `${shopItem.minPriceETB.toLocaleString("en-US")} ETB`
                          : `${shopItem.minPriceETB.toLocaleString("en-US")} – ${shopItem.maxPriceETB.toLocaleString("en-US")} ETB`
                        : "Check Telegram"}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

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
