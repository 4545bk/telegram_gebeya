import type { Filter, Sort } from "mongodb";
import {
  CATEGORIES,
  normalizePostType,
  normalizeRecord,
  stripClientItem,
  type CatalogItem,
  type Category,
  type PostType,
  type RawIngestRecord,
} from "./listings";
import { getMongoDb } from "./mongo";
import type { SearchFacets, SortMode } from "./search";

const LEGACY_FASHION_CATEGORIES = ["fashion", "jacket", "pants", "shirt", "dress", "bag"];
const NON_SHOPPING_SECTORS = ["job", "opportunity", "education"];

export interface MongoSearchFilterInput {
  tokenGroups?: string[][];
  sector?: PostType | null;
  shoppingDefaultMode?: boolean;
  mode?: string | null;
  category?: string | null;
  shopScope?: string;
  size?: string | null;
  location?: string | null;
  availableOnly?: boolean;
  minPrice?: number | null;
  maxPrice?: number | null;
  activeHandles?: string[];
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Pure, unit-testable MongoDB filter builder for 100,000+ listing scale.
 * Aligns directly with Stage 1 compound indexes & `products_search_text` index.
 */
export function buildMongoSearchFilter(input: MongoSearchFilterInput): {
  filter: Filter<RawIngestRecord>;
  hasTextSearch: boolean;
} {
  const andClauses: Filter<RawIngestRecord>[] = [
    { isProduct: { $ne: false } },
    { archived: { $ne: true } },
  ];

  if (input.shopScope) {
    andClauses.push({ channel: input.shopScope.toLowerCase() });
  } else if (input.activeHandles && input.activeHandles.length > 0) {
    andClauses.push({ channel: { $in: input.activeHandles } });
  }

  if (input.sector) {
    if (input.sector === "product") {
      andClauses.push({
        $or: [{ postType: "product" }, { postType: { $exists: false } }, { postType: null }],
      });
      andClauses.push({ "images.0": { $exists: true } } as Filter<RawIngestRecord>);
    } else {
      andClauses.push({ postType: input.sector });
    }
  } else if (input.shoppingDefaultMode) {
    andClauses.push({
      $or: [
        { postType: { $exists: false } },
        { postType: null },
        { postType: { $nin: NON_SHOPPING_SECTORS } },
      ],
    });
    andClauses.push({ "images.0": { $exists: true } } as Filter<RawIngestRecord>);
  }

  if (input.category && input.category !== "all") {
    if (input.category === "fashion") {
      andClauses.push({ category: { $in: LEGACY_FASHION_CATEGORIES } });
    } else {
      andClauses.push({ category: input.category });
    }
  }

  if (input.mode) {
    andClauses.push({
      employmentType: { $regex: `^${escapeRegex(input.mode)}$`, $options: "i" },
    });
  }

  if (input.size) {
    andClauses.push({
      size: { $regex: `^${escapeRegex(input.size)}$`, $options: "i" },
    });
  }

  if (input.location) {
    andClauses.push({
      location: { $regex: escapeRegex(input.location), $options: "i" },
    });
  }

  if (input.availableOnly) {
    andClauses.push({ status: "available" });
  }

  const priceCond: Record<string, number> = {};
  if (typeof input.minPrice === "number" && Number.isFinite(input.minPrice)) {
    priceCond.$gte = input.minPrice;
  }
  if (
    typeof input.maxPrice === "number" &&
    Number.isFinite(input.maxPrice) &&
    input.maxPrice > 0
  ) {
    priceCond.$lte = input.maxPrice;
  }
  if (Object.keys(priceCond).length > 0) {
    andClauses.push({ priceETB: priceCond } as Filter<RawIngestRecord>);
  }

  let hasTextSearch = false;
  if (input.tokenGroups && input.tokenGroups.length > 0) {
    // Flatten expanded Amharic+English synonyms into a single MongoDB $text query
    const terms = Array.from(
      new Set(
        input.tokenGroups
          .flat()
          .map((t) => t.trim())
          .filter((t) => t.length >= 2)
      )
    ).slice(0, 14);
    if (terms.length > 0) {
      andClauses.push({ $text: { $search: terms.join(" ") } });
      hasTextSearch = true;
    }
  }

  const filter: Filter<RawIngestRecord> =
    andClauses.length === 1 ? andClauses[0]! : { $and: andClauses };
  return { filter, hasTextSearch };
}

export function buildMongoSortSpec(
  sort: SortMode,
  hasTextSearch: boolean,
  shopScope?: string
): Sort {
  const spec: Record<string, 1 | -1 | { $meta: "textScore" }> = {};
  if (shopScope && (sort === "newest" || sort === "relevance")) {
    spec.pinned = -1;
  }
  if (sort === "price_asc") {
    spec.priceETB = 1;
    spec.postedAt = -1;
    return spec;
  }
  if (sort === "price_desc") {
    spec.priceETB = -1;
    spec.postedAt = -1;
    return spec;
  }
  if (sort === "relevance" && hasTextSearch) {
    spec.score = { $meta: "textScore" };
    spec.postedAt = -1;
    return spec;
  }
  spec.postedAt = -1;
  spec.messageId = -1;
  return spec;
}

export interface MongoPageQueryResult {
  items: CatalogItem[];
  total: number;
}

/**
 * Executes a paginated, indexed MongoDB query directly against Atlas (no 2,000-doc RAM cap!).
 * Strictly excludes `embedding` from network projection to keep payload tiny.
 */
export async function queryMongoCatalogPage(input: {
  filterInput: MongoSearchFilterInput;
  sort: SortMode;
  skip: number;
  limit: number;
  timeoutMs?: number;
}): Promise<MongoPageQueryResult | null> {
  const db = await getMongoDb().catch(() => null);
  if (!db) return null;

  const { filter, hasTextSearch } = buildMongoSearchFilter(input.filterInput);
  const sortSpec = buildMongoSortSpec(
    input.sort,
    hasTextSearch,
    input.filterInput.shopScope
  );
  const maxTimeMS = input.timeoutMs ?? 2500;
  const productsCol = db.collection<RawIngestRecord>("products");

  try {
    const projection: Record<string, 0 | 1 | { $meta: "textScore" }> = {
      embedding: 0,
      ...(hasTextSearch && input.sort === "relevance"
        ? { score: { $meta: "textScore" } }
        : {}),
    };

    const [total, docs] = await Promise.all([
      productsCol.countDocuments(filter, { maxTimeMS }),
      productsCol
        .find(filter, { projection, maxTimeMS })
        .sort(sortSpec)
        .skip(Math.max(0, input.skip))
        .limit(Math.max(1, Math.min(60, input.limit)))
        .toArray(),
    ]);

    return {
      total,
      items: docs.map((d) => stripClientItem(normalizeRecord(d))),
    };
  } catch (error) {
    console.warn(
      "[bondasync-web] Stage 2 MongoDB page query fallback:",
      error instanceof Error ? error.message : String(error)
    );
    return null;
  }
}

interface CachedDbFacets {
  expiresAt: number;
  data: Partial<SearchFacets>;
}

declare global {
  // eslint-disable-next-line no-var
  var __tgDbFacetsCache: Map<string, CachedDbFacets> | undefined;
}

function getDbFacetsCache(): Map<string, CachedDbFacets> {
  if (!globalThis.__tgDbFacetsCache) {
    globalThis.__tgDbFacetsCache = new Map();
  }
  return globalThis.__tgDbFacetsCache;
}

const VALID_CATEGORIES_SET = new Set<string>(CATEGORIES);
const LEGACY_FASHION_SET = new Set(["jacket", "pants", "shirt", "dress", "bag"]);

/**
 * Computes exact catalog totals, category counts, sector counts, and price bounds
 * across 100,000+ listings in ONE MongoDB `$facet` aggregation pipeline (cached 3m in RAM).
 */
export async function loadMongoFacetsSummary(
  shopScope?: string,
  activeHandles?: string[]
): Promise<Partial<SearchFacets> | null> {
  const cacheKey = shopScope ? `shop:${shopScope}` : "__all__";
  const cache = getDbFacetsCache();
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const db = await getMongoDb().catch(() => null);
  if (!db) return null;

  const match: Record<string, unknown> = {
    isProduct: { $ne: false },
    archived: { $ne: true },
  };
  if (shopScope) {
    match.channel = shopScope.toLowerCase();
  } else if (activeHandles && activeHandles.length > 0) {
    match.channel = { $in: activeHandles };
  }

  try {
    const [agg] = await db
      .collection("products")
      .aggregate<{
        total: Array<{ count: number }>;
        categories: Array<{ _id: string | null; count: number }>;
        sectors: Array<{ _id: string | null; count: number }>;
        shops: Array<{ _id: string | null; count: number }>;
        priceBounds: Array<{ min: number | null; max: number | null }>;
      }>(
        [
          { $match: match },
          {
            $facet: {
              total: [{ $count: "count" }],
              categories: [
                { $group: { _id: "$category", count: { $sum: 1 } } },
                { $sort: { count: -1 } },
              ],
              sectors: [
                {
                  $group: {
                    _id: { $ifNull: ["$postType", "product"] },
                    count: { $sum: 1 },
                  },
                },
                { $sort: { count: -1 } },
              ],
              shops: [
                { $group: { _id: "$channel", count: { $sum: 1 } } },
                { $sort: { count: -1 } },
                { $limit: 120 },
              ],
              priceBounds: [
                { $match: { priceETB: { $type: "number", $gt: 0 } } },
                {
                  $group: {
                    _id: null,
                    min: { $min: "$priceETB" },
                    max: { $max: "$priceETB" },
                  },
                },
              ],
            },
          },
        ],
        { maxTimeMS: 2500 }
      )
      .toArray();

    if (!agg) return null;

    // Fold legacy fashion subcategories into canonical `fashion`
    const catMap = new Map<Category, number>();
    for (const row of agg.categories) {
      const raw = String(row._id ?? "other").toLowerCase();
      const canonical: Category = LEGACY_FASHION_SET.has(raw)
        ? "fashion"
        : VALID_CATEGORIES_SET.has(raw)
          ? (raw as Category)
          : "other";
      catMap.set(canonical, (catMap.get(canonical) ?? 0) + row.count);
    }

    const sectorMap = new Map<PostType, number>();
    for (const row of agg.sectors) {
      const pt = normalizePostType(row._id);
      sectorMap.set(pt, (sectorMap.get(pt) ?? 0) + row.count);
    }

    const totalCatalogCount = agg.total[0]?.count ?? 0;
    const minP = agg.priceBounds[0]?.min ?? 0;
    const maxP = agg.priceBounds[0]?.max ?? 0;

    const summary: Partial<SearchFacets> = {
      totalCatalogCount,
      categories: Array.from(catMap.entries())
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count),
      sectors: Array.from(sectorMap.entries())
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count),
      shops: agg.shops
        .filter((s): s is { _id: string; count: number } => Boolean(s._id))
        .map((s) => ({ value: s._id.toLowerCase(), count: s.count })),
      priceBounds: {
        min: minP,
        max: maxP,
      },
    };

    cache.set(cacheKey, { expiresAt: Date.now() + 180_000, data: summary });
    return summary;
  } catch (error) {
    console.warn(
      "[bondasync-web] Stage 2 DB facets fallback:",
      error instanceof Error ? error.message : String(error)
    );
    return null;
  }
}
