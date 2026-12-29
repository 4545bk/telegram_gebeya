import {
  loadCatalog,
  type CatalogItem,
  type Category,
  type PostType,
  type ShopSummary,
} from "./listings";

export type SortMode =
  | "relevance"
  | "newest"
  | "price_asc"
  | "price_desc"
  | "popular";

export interface SearchQuery {
  q?: string;
  sector?: string;
  mode?: string;
  category?: string;
  shop?: string;
  size?: string;
  location?: string;
  minPrice?: number;
  maxPrice?: number;
  availableOnly?: boolean;
  sort?: SortMode;
  cursor?: number;
  limit?: number;
}

export interface FacetBucket {
  value: string;
  count: number;
}

export interface SearchFacets {
  sectors: Array<{ value: PostType; count: number }>;
  modes: FacetBucket[];
  categories: Array<{ value: Category; count: number }>;
  shops: FacetBucket[];
  locations: FacetBucket[];
  sizes: FacetBucket[];
  priceBounds: {
    min: number;
    max: number;
  };
  totalCatalogCount: number;
}

export interface SearchResponse {
  items: CatalogItem[];
  total: number;
  cursor: number;
  nextCursor: number | null;
  hasMore: boolean;
  sort: SortMode;
  facets: SearchFacets;
  shops: ShopSummary[];
  dataSource: "mongodb" | "json";
  dbError?: string;
}

export interface SearchSuggestion {
  type: "category" | "brand" | "shop" | "item";
  label: string;
  value: string;
  meta?: string;
}

// Lightweight Amharic -> English query expansion so Ethiopic searches match AI-extracted English titles
const AMHARIC_SYNONYMS: Record<string, string[]> = {
  ጫማ: ["shoes", "sneakers", "boot"],
  ጃኬት: ["jacket", "bomber", "coat"],
  ሱሪ: ["pants", "jeans", "trouser"],
  ቀሚስ: ["dress"],
  ሸሚዝ: ["shirt"],
  ቦርሳ: ["bag", "backpack"],
  ስልክ: ["phones", "iphone", "samsung"],
  ላፕቶፕ: ["laptop", "electronics"],
  ሶፋ: ["sofa", "furniture"],
  አልጋ: ["bed", "furniture"],
  መኪና: ["cars", "toyota", "suzuki"],
  ሽቶ: ["perfume", "cosmetics"],
  ቦንዳ: ["thrift", "fashion"],
  አዲስ: ["new"],
  ስራ: ["job", "vacancy", "hiring"],
  ክፍት: ["job", "vacancy"],
  ስኮላርሺፕ: ["scholarship", "opportunity", "grant"],
  ቤት: ["real_estate", "apartment", "house", "home"],
  ኪራይ: ["rent", "real_estate", "apartment"],
  ጂም: ["gym", "fitness"],
  ፊትነስ: ["fitness", "gym", "workout"],
  ኮርስ: ["course", "education", "bootcamp"],
  ዝግጅት: ["event", "concert", "festival"],
  አገልግሎት: ["service"],
};

export function parseViewsCount(viewsRaw: string | null): number {
  if (!viewsRaw) return 0;
  const cleaned = viewsRaw.trim().toUpperCase().replace(/,/g, "");
  const match = cleaned.match(/^([\d.]+)\s*([KM])?$/);
  if (!match?.[1]) return 0;
  const base = Number.parseFloat(match[1]);
  if (!Number.isFinite(base)) return 0;
  if (match[2] === "M") return Math.round(base * 1_000_000);
  if (match[2] === "K") return Math.round(base * 1_000);
  return Math.round(base);
}

export function isWithinEditDistanceOne(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
    } else {
      edits += 1;
      if (edits > 1) return false;
      if (a.length > b.length) i += 1;
      else if (b.length > a.length) j += 1;
      else {
        i += 1;
        j += 1;
      }
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

export function expandTokens(query: string): string[][] {
  const rawTokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8);

  return rawTokens.map((tok) => {
    const clean = tok.replace(/^@/, "");
    const syns = AMHARIC_SYNONYMS[clean];
    return syns ? [clean, ...syns] : [clean];
  });
}

export function scoreItem(item: CatalogItem, tokenGroups: string[][], nowMs: number): number {
  const titleLower = item.title.toLowerCase();
  const titleWords = titleLower.split(/[^a-z0-9\u1200-\u137f]+/).filter(Boolean);
  const brandLower = (item.brand ?? "").toLowerCase();
  const orgLower = (item.organization ?? "").toLowerCase();
  const modeLower = (item.employmentType ?? "").toLowerCase();
  const sectorLower = (item.postType ?? "product").toLowerCase();
  const catLower = item.category.toLowerCase();
  const subLower = (item.subCategory ?? "").toLowerCase();
  const colorLower = (item.color ?? "").toLowerCase();
  const locLower = (item.location ?? "").toLowerCase();
  const sizeLower = (item.size ?? "").toLowerCase();
  const channelLower = item.channel.toLowerCase();
  const captionLower = item.rawCaption.toLowerCase();

  let textScore = 0;

  if (tokenGroups.length > 0) {
    for (const group of tokenGroups) {
      let bestGroupScore = 0;

      for (const tok of group) {
        if (!tok) continue;

        if (titleWords.includes(tok)) {
          bestGroupScore = Math.max(bestGroupScore, 55);
        } else if (titleLower.includes(tok)) {
          bestGroupScore = Math.max(bestGroupScore, 40);
        }

        if (brandLower && brandLower.includes(tok)) {
          bestGroupScore = Math.max(bestGroupScore, 32);
        }
        if (orgLower && orgLower.includes(tok)) {
          bestGroupScore = Math.max(bestGroupScore, 30);
        }
        if (
          sectorLower === tok ||
          (modeLower && modeLower.includes(tok)) ||
          catLower === tok ||
          subLower === tok ||
          catLower.includes(tok) ||
          subLower.includes(tok)
        ) {
          bestGroupScore = Math.max(bestGroupScore, 22);
        }
        if (
          (colorLower && colorLower.includes(tok)) ||
          (locLower && locLower.includes(tok)) ||
          (sizeLower && sizeLower.includes(tok))
        ) {
          bestGroupScore = Math.max(bestGroupScore, 16);
        }
        if (channelLower.includes(tok)) {
          bestGroupScore = Math.max(bestGroupScore, 14);
        }
        if (captionLower.includes(tok)) {
          bestGroupScore = Math.max(bestGroupScore, 10);
        }

        // Typo-tolerant fuzzy match for >= 4-char tokens against title/brand words
        if (bestGroupScore === 0 && tok.length >= 4) {
          const fuzzyHit =
            titleWords.some((w) => w.length >= 4 && isWithinEditDistanceOne(tok, w)) ||
            (brandLower.length >= 4 && isWithinEditDistanceOne(tok, brandLower));
          if (fuzzyHit) {
            bestGroupScore = Math.max(bestGroupScore, 12);
          }
        }
      }

      // Require every token group to match somewhere
      if (bestGroupScore === 0) return -1;
      textScore += bestGroupScore;
    }
  }

  // Quality, availability, freshness & popularity signals
  const availabilityBoost = item.status === "available" ? 25 : 0;

  let freshnessBoost = 0;
  if (item.postedAt) {
    const ageDays = Math.max(0, (nowMs - Date.parse(item.postedAt)) / (1000 * 60 * 60 * 24));
    if (Number.isFinite(ageDays)) {
      freshnessBoost = Math.max(0, 15 * Math.exp(-ageDays / 21));
    }
  }

  const views = parseViewsCount(item.viewsRaw);
  const popularityBoost = views > 0 ? Math.min(12, Math.log10(views + 1) * 3) : 0;

  return textScore + availabilityBoost + freshnessBoost + popularityBoost;
}

export function buildFacets(scopeItems: CatalogItem[]): SearchFacets {
  const sectorMap = new Map<PostType, number>();
  const modeMap = new Map<string, number>();
  const catMap = new Map<Category, number>();
  const shopMap = new Map<string, number>();
  const locMap = new Map<string, number>();
  const sizeMap = new Map<string, number>();
  let minPrice = Number.POSITIVE_INFINITY;
  let maxPrice = 0;

  for (const item of scopeItems) {
    const sector: PostType = item.postType ?? "product";
    sectorMap.set(sector, (sectorMap.get(sector) ?? 0) + 1);
    if (item.employmentType) {
      modeMap.set(item.employmentType, (modeMap.get(item.employmentType) ?? 0) + 1);
    }
    catMap.set(item.category, (catMap.get(item.category) ?? 0) + 1);
    shopMap.set(item.channel, (shopMap.get(item.channel) ?? 0) + 1);
    if (item.location) {
      locMap.set(item.location, (locMap.get(item.location) ?? 0) + 1);
    }
    if (item.size) {
      sizeMap.set(item.size, (sizeMap.get(item.size) ?? 0) + 1);
    }
    if (typeof item.priceETB === "number") {
      if (item.priceETB < minPrice) minPrice = item.priceETB;
      if (item.priceETB > maxPrice) maxPrice = item.priceETB;
    }
  }

  const sizeOrder = ["XS", "S", "M", "L", "XL", "XXL", "2XL", "3XL"];

  return {
    sectors: Array.from(sectorMap.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count),
    modes: Array.from(modeMap.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count),
    categories: Array.from(catMap.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count),
    shops: Array.from(shopMap.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value)),
    locations: Array.from(locMap.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)),
    sizes: Array.from(sizeMap.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => {
        const idxA = sizeOrder.indexOf(a.value.toUpperCase());
        const idxB = sizeOrder.indexOf(b.value.toUpperCase());
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return a.value.localeCompare(b.value, undefined, { numeric: true });
      }),
    priceBounds: {
      min: Number.isFinite(minPrice) ? minPrice : 200,
      max: maxPrice > 0 ? maxPrice : 5000,
    },
    totalCatalogCount: scopeItems.length,
  };
}

export async function searchCatalog(params: SearchQuery = {}): Promise<SearchResponse> {
  const shopScope =
    params.shop && params.shop !== "all" ? params.shop.trim().toLowerCase() : undefined;

  const { items: allItems, shops, dataSource, dbError } = await loadCatalog(shopScope);
  const facets = buildFacets(allItems);

  const q = params.q?.trim() ?? "";
  const tokenGroups = expandTokens(q);
  const sector =
    params.sector && params.sector !== "all"
      ? params.sector.trim().toLowerCase()
      : null;
  const mode =
    params.mode && params.mode !== "all"
      ? params.mode.trim().toLowerCase()
      : null;
  const category =
    params.category && params.category !== "all"
      ? params.category.trim().toLowerCase()
      : null;
  const size =
    params.size && params.size !== "all" ? params.size.trim() : null;
  const location =
    params.location && params.location !== "all" ? params.location.trim() : null;
  const availableOnly = Boolean(params.availableOnly);
  const minPrice =
    typeof params.minPrice === "number" && Number.isFinite(params.minPrice)
      ? params.minPrice
      : null;
  const maxPrice =
    typeof params.maxPrice === "number" && Number.isFinite(params.maxPrice)
      ? params.maxPrice
      : null;

  const effectiveSort: SortMode =
    params.sort ?? (q.length > 0 ? "relevance" : "newest");
  const cursor = Math.max(0, Math.floor(params.cursor ?? 0));
  const limit = Math.max(1, Math.min(60, Math.floor(params.limit ?? 24)));

  const nowMs = Date.now();
  const scored: Array<{ item: CatalogItem; score: number }> = [];

  for (const item of allItems) {
    if (sector && (item.postType ?? "product") !== sector) continue;
    if (mode && (item.employmentType ?? "").toLowerCase() !== mode) continue;
    if (category && item.category !== category) continue;
    if (size && item.size !== size) continue;
    if (location && item.location !== location) continue;
    if (availableOnly && item.status === "sold") continue;
    if (minPrice !== null && (item.priceETB === null || item.priceETB < minPrice)) {
      continue;
    }
    if (
      maxPrice !== null &&
      maxPrice < facets.priceBounds.max &&
      item.priceETB !== null &&
      item.priceETB > maxPrice
    ) {
      continue;
    }

    const score = scoreItem(item, tokenGroups, nowMs);
    if (score < 0) continue;

    scored.push({ item, score });
  }

  scored.sort((a, b) => {
    if (effectiveSort === "price_asc") {
      return (
        (a.item.priceETB ?? Number.MAX_SAFE_INTEGER) -
        (b.item.priceETB ?? Number.MAX_SAFE_INTEGER)
      );
    }
    if (effectiveSort === "price_desc") {
      return (b.item.priceETB ?? -1) - (a.item.priceETB ?? -1);
    }
    if (effectiveSort === "popular") {
      const viewsDiff =
        parseViewsCount(b.item.viewsRaw) - parseViewsCount(a.item.viewsRaw);
      if (viewsDiff !== 0) return viewsDiff;
    }
    if (effectiveSort === "relevance") {
      if (b.score !== a.score) return b.score - a.score;
    }
    const timeA = a.item.postedAt ? Date.parse(a.item.postedAt) : 0;
    const timeB = b.item.postedAt ? Date.parse(b.item.postedAt) : 0;
    return timeB - timeA || b.item.messageId - a.item.messageId;
  });

  const total = scored.length;
  const pageItems = scored.slice(cursor, cursor + limit).map((entry) => entry.item);
  const nextCursor = cursor + pageItems.length < total ? cursor + pageItems.length : null;

  return {
    items: pageItems,
    total,
    cursor,
    nextCursor,
    hasMore: nextCursor !== null,
    sort: effectiveSort,
    facets,
    shops,
    dataSource,
    dbError,
  };
}

export async function getSearchSuggestions(
  rawQuery: string,
  shopScope?: string
): Promise<SearchSuggestion[]> {
  const q = rawQuery.trim().toLowerCase();
  if (q.length < 1) return [];

  const { items, shops } = await loadCatalog(
    shopScope && shopScope !== "all" ? shopScope : undefined
  );
  const suggestions: SearchSuggestion[] = [];
  const seen = new Set<string>();

  const pushUnique = (s: SearchSuggestion) => {
    const key = `${s.type}:${s.value.toLowerCase()}`;
    if (seen.has(key) || suggestions.length >= 8) return;
    seen.add(key);
    suggestions.push(s);
  };

  // Matching categories
  const catCounts = new Map<string, number>();
  for (const item of items) {
    catCounts.set(item.category, (catCounts.get(item.category) ?? 0) + 1);
  }
  for (const [cat, count] of catCounts.entries()) {
    if (cat.includes(q)) {
      pushUnique({
        type: "category",
        label: cat.charAt(0).toUpperCase() + cat.slice(1),
        value: cat,
        meta: `${count} items`,
      });
    }
  }

  // Matching shops
  if (!shopScope) {
    for (const shop of shops) {
      if (shop.channel.includes(q.replace(/^@/, ""))) {
        pushUnique({
          type: "shop",
          label: `@${shop.channel}`,
          value: shop.channel,
          meta: `${shop.availableCount} available`,
        });
      }
    }
  }

  // Matching brands
  const brandCounts = new Map<string, number>();
  for (const item of items) {
    if (item.brand && item.brand.toLowerCase().includes(q)) {
      brandCounts.set(item.brand, (brandCounts.get(item.brand) ?? 0) + 1);
    }
  }
  for (const [brand, count] of Array.from(brandCounts.entries()).sort((a, b) => b[1] - a[1])) {
    pushUnique({
      type: "brand",
      label: brand,
      value: brand,
      meta: `${count} item${count === 1 ? "" : "s"}`,
    });
  }

  // Matching product titles
  for (const item of items) {
    if (suggestions.length >= 8) break;
    if (
      item.title.toLowerCase().includes(q) ||
      (item.subCategory && item.subCategory.toLowerCase().includes(q))
    ) {
      pushUnique({
        type: "item",
        label: item.title,
        value: item.title,
        meta:
          item.priceETB !== null
            ? `${item.priceETB.toLocaleString("en-US")} ETB`
            : `@${item.channel}`,
      });
    }
  }

  return suggestions;
}
