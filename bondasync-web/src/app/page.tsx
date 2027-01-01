import { CatalogBrowser, type InitialFilterState } from "@/components/CatalogBrowser";
import type { CategoryShowcaseData, MegaMenuTile } from "@/components/CategoryMegaMenu";
import { HomeShowcase } from "@/components/HomeShowcase";
import { MobileHome } from "@/components/mobile/MobileHome";
import type { CardProduct, CardShop } from "@/components/mobile/types";
import { RecentlyViewedStrip } from "@/components/RecentlyViewedStrip";
import { RetryButton } from "@/components/RetryButton";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { buildMobileCategoryStats } from "@/lib/categories";
import { isNonShoppingItem, rankPersonalizedFeed } from "@/lib/feed";
import {
  filterShoppingShops,
  loadCatalog,
  stripClientItem,
  type CatalogItem,
  type Category,
  type ShopSummary,
} from "@/lib/listings";
import { searchCatalog, type SortMode } from "@/lib/search";

export const dynamic = "force-dynamic";

const VALID_SORTS = new Set<SortMode>([
  "relevance",
  "newest",
  "price_asc",
  "price_desc",
  "popular",
]);

interface LandingSnapshotCache {
  expiresAt: number;
  initialSearch: Awaited<ReturnType<typeof searchCatalog>>;
  shops: ShopSummary[];
  availableCount: number;
  shoppingListingCount: number;
  aiCount: number;
  categoryCount: number;
  freshDrops: CatalogItem[];
  priceDrops: CatalogItem[];
  showcase: CategoryShowcaseData;
  mobileCategoryStats: Record<string, { count: number; image?: string }>;
  mobileForYou: CardProduct[];
  mobileTrending: CardProduct[];
  mobileShops: CardShop[];
  mobileListings: CardProduct[];
}

declare global {
  // eslint-disable-next-line no-var
  var __htLandingSnapshot: LandingSnapshotCache | undefined;
}

const LANDING_SNAPSHOT_TTL_MS = 30_000;

async function getCachedDefaultLandingSnapshot(): Promise<LandingSnapshotCache> {
  const now = Date.now();
  const cached = globalThis.__htLandingSnapshot;
  if (cached && cached.expiresAt > now && !cached.initialSearch.dbError) {
    return cached;
  }

  const [initialSearch, fullCatalog] = await Promise.all([
    searchCatalog({
      sector: "all",
      mode: "all",
      category: "all",
      shop: "all",
      size: "all",
      location: "all",
      strictCity: false,
      availableOnly: false,
      sort: "newest",
      page: 1,
      limit: 24,
    }),
    loadCatalog(),
  ]);

  const { shops: allShops, facets } = initialSearch;
  const shops = filterShoppingShops(allShops, fullCatalog.items);
  const availableCount = shops.reduce((sum, s) => sum + s.availableCount, 0);
  const shoppingListingCount = initialSearch.total;
  const aiCount = initialSearch.items.filter((i) => i.aiExtracted).length;
  const categoryCount = facets.categories.length;
  const freshDrops = selectFreshDrops(fullCatalog.items, 12).map(stripClientItem);
  const priceDrops = fullCatalog.items
    .filter(
      (item) =>
        item.status === "available" &&
        item.images.length > 0 &&
        !isNonShoppingItem(item) &&
        typeof item.priceDropPercent === "number" &&
        item.priceDropPercent >= 3
    )
    .slice(0, 8)
    .map(stripClientItem);
  const showcase = buildCategoryShowcase(fullCatalog.items);
  const mobileCategoryStats = buildMobileCategoryStats(fullCatalog.items);
  const mobileForYou = (freshDrops.length > 0 ? freshDrops : initialSearch.items)
    .slice(0, 6)
    .map(toCardProduct);
  const mobileTrending = selectTrendingMobileCards(fullCatalog.items, 6);
  const mobileShops = [...shops]
    .sort((a, b) => b.availableCount - a.availableCount)
    .slice(0, 8)
    .map(toCardShop);
  const mobileListings = initialSearch.items.map(toCardProduct);

  const snapshot: LandingSnapshotCache = {
    expiresAt: now + LANDING_SNAPSHOT_TTL_MS,
    initialSearch,
    shops,
    availableCount,
    shoppingListingCount,
    aiCount,
    categoryCount,
    freshDrops,
    priceDrops,
    showcase,
    mobileCategoryStats,
    mobileForYou,
    mobileTrending,
    mobileShops,
    mobileListings,
  };

  if (!initialSearch.dbError && facets.totalCatalogCount > 0) {
    globalThis.__htLandingSnapshot = snapshot;
  }
  return snapshot;
}

const CATEGORY_DISPLAY_NAMES: Record<Category, string> = {
  phones: "Smartphones",
  electronics: "Electronics & Laptops",
  fashion: "Fashion & Bonda",
  shoes: "Shoes & Sneakers",
  furniture: "Furniture",
  cosmetics: "Beauty & Perfume",
  cars: "Cars & Vehicles",
  toys: "Toys & Kids",
  home: "Home & Living",
  other: "More Finds",
};

function pickStr(val: string | string[] | undefined): string {
  return Array.isArray(val) ? (val[0] ?? "") : (val ?? "");
}

function selectFreshDrops(items: CatalogItem[], maxCount = 12): CatalogItem[] {
  const availableWithPhoto = items.filter(
    (item) =>
      item.status === "available" &&
      item.images.length > 0 &&
      !isNonShoppingItem(item)
  );
  const picked: CatalogItem[] = [];
  const pickedIds = new Set<string>();
  const seenCategories = new Set<string>();
  const seenShops = new Set<string>();

  for (const item of availableWithPhoto) {
    if (picked.length >= maxCount) break;
    if (!seenCategories.has(item.category) && !seenShops.has(item.channel)) {
      seenCategories.add(item.category);
      seenShops.add(item.channel);
      pickedIds.add(item.id);
      picked.push(item);
    }
  }

  for (const item of availableWithPhoto) {
    if (picked.length >= maxCount) break;
    if (!pickedIds.has(item.id) && !seenShops.has(item.channel)) {
      seenShops.add(item.channel);
      pickedIds.add(item.id);
      picked.push(item);
    }
  }

  return picked;
}

function buildCategoryShowcase(allItems: CatalogItem[]): CategoryShowcaseData {
  const visual = allItems.filter(
    (i) =>
      i.images.length > 0 &&
      i.postType !== "job" &&
      i.postType !== "opportunity" &&
      i.postType !== "education"
  );

  const byCategory: Record<string, MegaMenuTile[]> = {};
  const categoryStats = new Map<Category, { count: number; image: string | null }>();

  for (const item of visual) {
    const stat = categoryStats.get(item.category) ?? { count: 0, image: null };
    stat.count += 1;
    if (!stat.image && item.status === "available" && item.images[0]) {
      stat.image = item.images[0];
    } else if (!stat.image && item.images[0]) {
      stat.image = item.images[0];
    }
    categoryStats.set(item.category, stat);

    const list = byCategory[item.category] ?? [];
    // Group unique subcategories/brands/titles up to 11 circular visual tiles per category
    if (list.length < 11) {
      const subLabel =
        item.subCategory && item.subCategory.length >= 3
          ? item.subCategory.charAt(0).toUpperCase() + item.subCategory.slice(1)
          : item.brand && item.brand.length >= 2
            ? item.brand
            : item.title.split(/\s+/).slice(0, 2).join(" ");
      const key = subLabel.toLowerCase();
      if (!list.some((t) => t.label.toLowerCase() === key)) {
        list.push({
          label: subLabel,
          href: `/?category=${encodeURIComponent(item.category)}&q=${encodeURIComponent(subLabel)}#catalog-section`,
          image: item.images[0] ?? null,
          hot: list.length < 3,
        });
      }
    }
    byCategory[item.category] = list;
  }

  const rankedCats = Array.from(categoryStats.entries()).sort(
    (a, b) => b[1].count - a[1].count
  );

  const forYou: MegaMenuTile[] = [];
  for (const [cat, stat] of rankedCats) {
    forYou.push({
      label: CATEGORY_DISPLAY_NAMES[cat] ?? cat,
      href: `/?category=${encodeURIComponent(cat)}#catalog-section`,
      image: stat.image,
      hot: forYou.length < 5,
    });
  }
  // Fill remaining "Categories for you" slots with top subcategories across categories
  for (const [cat] of rankedCats) {
    for (const tile of byCategory[cat] ?? []) {
      if (forYou.length >= 17) break;
      if (!forYou.some((f) => f.label.toLowerCase() === tile.label.toLowerCase())) {
        forYou.push(tile);
      }
    }
  }

  const spotlight = rankedCats.slice(0, 3).map(([category, stat]) => ({
    category,
    label: CATEGORY_DISPLAY_NAMES[category] ?? category,
    image: stat.image,
    count: stat.count,
  }));

  return { forYou, byCategory, spotlight };
}

function toCardProduct(item: CatalogItem): CardProduct {
  return {
    id: item.id,
    href: `/p/${encodeURIComponent(item.channel)}/${item.messageId}`,
    title: item.title,
    price: item.priceETB,
    shop: `@${item.channel}`,
    image: item.images[0] ?? null,
  };
}

function toCardShop(shop: ShopSummary): CardShop {
  const priceRange =
    shop.minPriceETB !== null && shop.maxPriceETB !== null
      ? `${shop.minPriceETB.toLocaleString("en-US")} – ${shop.maxPriceETB.toLocaleString("en-US")} ETB`
      : undefined;
  return {
    handle: shop.channel,
    href: `/s/${encodeURIComponent(shop.channel)}`,
    available: shop.availableCount,
    priceRange,
  };
}

function selectTrendingMobileCards(items: CatalogItem[], maxCount = 6): CardProduct[] {
  return rankPersonalizedFeed(items, null, "trending", maxCount).map((entry) =>
    toCardProduct(entry.item)
  );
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
  const city = pickStr(sp.city).trim() || "";
  const strictCity =
    pickStr(sp.strictCity) === "1" || pickStr(sp.strictCity) === "true";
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

  const filtersParam = pickStr(sp.filters).trim();
  const isLandingView =
    !q && sector === "all" && category === "all" && shop === "all" && page === 1;
  const isPureDefaultLanding =
    isLandingView &&
    minPrice === null &&
    maxPrice === null &&
    !availableOnly &&
    location === "all" &&
    size === "all" &&
    mode === "all" &&
    !city &&
    !strictCity &&
    !filtersParam &&
    sort === "newest";

  let initialSearch: Awaited<ReturnType<typeof searchCatalog>>;
  let shops: ShopSummary[];
  let availableCount: number;
  let shoppingListingCount: number;
  let aiCount: number;
  let categoryCount: number;
  let freshDrops: CatalogItem[];
  let priceDrops: CatalogItem[];
  let showcase: CategoryShowcaseData;
  let mobileCategoryStats: Record<string, { count: number; image?: string }>;
  let mobileForYou: CardProduct[];
  let mobileTrending: CardProduct[];
  let mobileShops: CardShop[];
  let mobileListings: CardProduct[];

  if (isPureDefaultLanding) {
    const snap = await getCachedDefaultLandingSnapshot();
    initialSearch = snap.initialSearch;
    shops = snap.shops;
    availableCount = snap.availableCount;
    shoppingListingCount = snap.shoppingListingCount;
    aiCount = snap.aiCount;
    categoryCount = snap.categoryCount;
    freshDrops = snap.freshDrops;
    priceDrops = snap.priceDrops;
    showcase = snap.showcase;
    mobileCategoryStats = snap.mobileCategoryStats;
    mobileForYou = snap.mobileForYou;
    mobileTrending = snap.mobileTrending;
    mobileShops = snap.mobileShops;
    mobileListings = snap.mobileListings;
  } else {
    const [searchRes, fullCatalog] = await Promise.all([
      searchCatalog({
        q: q || undefined,
        sector,
        mode,
        category,
        shop,
        size,
        location,
        city: city || undefined,
        strictCity,
        minPrice: minPrice ?? undefined,
        maxPrice: maxPrice ?? undefined,
        availableOnly,
        sort,
        page,
        limit: 24,
      }),
      loadCatalog(),
    ]);
    initialSearch = searchRes;
    shops = filterShoppingShops(initialSearch.shops, fullCatalog.items);
    availableCount = shops.reduce((sum, s) => sum + s.availableCount, 0);
    shoppingListingCount = isLandingView
      ? initialSearch.total
      : initialSearch.facets.totalCatalogCount;
    aiCount = initialSearch.items.filter((i) => i.aiExtracted).length;
    categoryCount = initialSearch.facets.categories.length;
    freshDrops = isLandingView
      ? selectFreshDrops(fullCatalog.items, 12).map(stripClientItem)
      : [];
    priceDrops = isLandingView
      ? fullCatalog.items
          .filter(
            (item) =>
              item.status === "available" &&
              item.images.length > 0 &&
              !isNonShoppingItem(item) &&
              typeof item.priceDropPercent === "number" &&
              item.priceDropPercent >= 3
          )
          .slice(0, 8)
          .map(stripClientItem)
      : [];
    showcase = buildCategoryShowcase(fullCatalog.items);
    mobileCategoryStats = buildMobileCategoryStats(fullCatalog.items);
    mobileForYou = [];
    mobileTrending = [];
    mobileShops = [];
    mobileListings = [];
  }

  const { facets, dataSource, dbError } = initialSearch;
  const showMobileHome =
    isPureDefaultLanding && !dbError && facets.totalCatalogCount > 0;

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
        aiCount={aiCount > 0 ? shoppingListingCount : 0}
        dataSource={dataSource}
      />

      <main
        id="main-content"
        className="mx-auto max-w-[1680px] px-3 pb-10 sm:px-6 lg:px-8"
      >
        {showMobileHome && (
          <MobileHome
            feeds={{
              forYou: mobileForYou,
              trending: mobileTrending,
              following: [],
            }}
            shops={mobileShops}
            listings={mobileListings}
            shopCount={shops.length}
            totalListings={shoppingListingCount}
            hasMore={initialSearch.page < initialSearch.totalPages}
          />
        )}

        {/* Desktop hero & recently viewed: ALWAYS desktop-only (>= 768px) so mobile never falls back to the old 3-feature-block hero */}
        <div className="hidden md:block">
          <HomeShowcase
            shops={shops}
            freshDrops={freshDrops}
            priceDrops={priceDrops}
            totalCatalogCount={shoppingListingCount}
            categoryCount={categoryCount}
            showcase={showcase}
            mobileStats={mobileCategoryStats}
            isLandingView={isLandingView}
          />

          {isLandingView && <RecentlyViewedStrip />}
        </div>

        {/* Global Searchable Catalog: hidden on clean mobile landing (MobileHome handles it), shown on mobile search/filter URLs and always on desktop */}
        <div
          id="catalog-section"
          className={`scroll-mt-24 ${showMobileHome ? "hidden md:block" : "block pt-3 md:pt-0"}`}
        >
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
              key={`${q}|${sector}|${category}|${shop}|${page}|${sort}`}
              initialSearch={initialSearch}
              initialFilters={initialFilters}
              showShopFilter
            />
          )}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
