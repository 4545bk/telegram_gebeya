import { inferItemCity, normalizeCityParam } from "./cities";
import { loadMongoFacetsSummary, queryMongoCatalogPage } from "./db-search";
import {
  embedQueryVector,
  isVectorSearchConfigured,
  scoreVectorSimilarity,
} from "./embeddings";
import {
  loadCatalog,
  loadCatalogEmbeddings,
  normalizePostType,
  stripClientItem,
  type CatalogItem,
  type Category,
  type PostType,
  type ShopSummary,
} from "./listings";
import { getMongoDb } from "./mongo";
import { scoreSemanticIntent } from "./semantic";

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
  city?: string;
  strictCity?: boolean;
  minPrice?: number;
  maxPrice?: number;
  availableOnly?: boolean;
  sort?: SortMode;
  page?: number;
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
  cities: FacetBucket[];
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
  page: number;
  totalPages: number;
  limit: number;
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

export interface ParsedSmartQuery {
  cleanedQuery: string;
  extractedMinPrice: number | null;
  extractedMaxPrice: number | null;
  extractedLocation: string | null;
  extractedSize: string | null;
}

// Amharic + Ethiopian Latin transliteration -> English query expansion
const SYNONYM_MAP: Record<string, string[]> = {
  ጫማ: ["shoes", "sneakers", "boot"],
  chama: ["shoes", "sneakers", "boot"],
  ጃኬት: ["jacket", "bomber", "coat"],
  ሱሪ: ["pants", "jeans", "trouser"],
  suri: ["pants", "jeans", "trouser"],
  ቀሚስ: ["dress"],
  kemis: ["dress"],
  ሸሚዝ: ["shirt"],
  shemiz: ["shirt"],
  ቦርሳ: ["bag", "backpack"],
  borsa: ["bag", "backpack"],
  ስልክ: ["phones", "iphone", "samsung"],
  silke: ["phones", "iphone", "samsung"],
  silk: ["phones", "iphone", "samsung"],
  ላፕቶፕ: ["laptop", "electronics"],
  ሶፋ: ["sofa", "furniture"],
  አልጋ: ["bed", "furniture"],
  alga: ["bed", "furniture"],
  መኪና: ["cars", "toyota", "suzuki"],
  mekina: ["cars", "toyota", "suzuki"],
  ሽቶ: ["perfume", "cosmetics"],
  // Mission 34: Ethiopian Real Estate bedroom search synonyms
  "1br": ["1br", "1 bed", "1 bedroom", "one bedroom", "apartment"],
  "2br": ["2br", "2 bed", "2 bedroom", "two bedroom", "apartment"],
  "3br": ["3br", "3 bed", "3 bedroom", "three bedroom", "apartment"],
  studio: ["studio", "apartment", "condominium"],
  // Mission 37: Afaan Oromoo & Tigrinya Pan-Ethiopian commerce synonyms
  kophee: ["shoes", "sneakers", "boot"],
  bilbila: ["phones", "iphone", "samsung", "smartphone"],
  konkolaataa: ["cars", "toyota", "suzuki", "vehicle"],
  uffata: ["fashion", "shirt", "dress", "jacket"],
  mana: ["house", "apartment", "rent", "real_estate"],
  ጫማታት: ["shoes", "sneakers", "boot"],
  ተሌፎን: ["phones", "iphone", "samsung"],
  መኪናታት: ["cars", "toyota", "vehicle"],
  ገዛ: ["house", "apartment", "rent", "real_estate"],
  shito: ["perfume", "cosmetics"],
  ቦንዳ: ["thrift", "fashion"],
  bonda: ["thrift", "fashion"],
  አዲስ: ["new"],
  ስራ: ["job", "vacancy", "hiring"],
  sira: ["job", "vacancy", "hiring"],
  ክፍት: ["job", "vacancy"],
  ስኮላርሺፕ: ["scholarship", "opportunity", "grant"],
  ቤት: ["real_estate", "apartment", "house", "home"],
  bet: ["real_estate", "apartment", "house"],
  ኪራይ: ["rent", "real_estate", "apartment"],
  kiray: ["rent", "real_estate", "apartment"],
  ጂም: ["gym", "fitness"],
  ፊትነስ: ["fitness", "gym", "workout"],
  ኮርስ: ["course", "education", "bootcamp"],
  ዝግጅት: ["event", "concert", "festival"],
  አገልግሎት: ["service"],
};

const SMART_LOCATIONS: Array<{ canonical: string; pattern: RegExp }> = [
  { canonical: "Bole Bulbula", pattern: /\bbole\s+bulbula\b/i },
  { canonical: "Bole", pattern: /\bbole\b|ቦሌ/i },
  { canonical: "Megenagna", pattern: /\bmegenagna\b|መገናኛ/i },
  { canonical: "Piassa", pattern: /\bpiassa\b|\bpiazza\b|ፒያሳ/i },
  { canonical: "Merkato", pattern: /\bmerkato\b|\bmercato\b|መርካቶ/i },
  { canonical: "CMC", pattern: /\bcmc\b|ሲኤምሲ/i },
  { canonical: "Kazanchis", pattern: /\bkazanchis\b|ካዛንቺስ/i },
  { canonical: "Sarbet", pattern: /\bsarbet\b|ሳር\s*ቤት/i },
  { canonical: "Gerji", pattern: /\bgerji\b|ገርጂ/i },
  { canonical: "Jemo", pattern: /\bjemo\b|ጀሞ/i },
  { canonical: "Summit", pattern: /\bsummit\b|ሰሚት/i },
  { canonical: "Ayat", pattern: /\bayat\b|አያት/i },
  { canonical: "Lebu", pattern: /\blebu\b|ለቡ/i },
  { canonical: "Hawassa", pattern: /\b(?:hawassa|awassa)\b|ሀዋሳ|አዋሳ/i },
  { canonical: "Adama", pattern: /\b(?:adama|nazret)\b|አዳማ|ናዝሬት/i },
  { canonical: "Bahir Dar", pattern: /\b(?:bahir\s*dar|bahirdar)\b|ባህር\s*ዳር/i },
  { canonical: "Dire Dawa", pattern: /\b(?:dire\s*dawa|diredawa)\b|ድሬ\s*ዳዋ|ድሬዳዋ/i },
  { canonical: "Harar", pattern: /\b(?:harar|harer)\b|ሀረር|ሐረር/i },
  { canonical: "Mekelle", pattern: /\b(?:mekelle|mekele)\b|መቀሌ|መቐለ/i },
  { canonical: "Gondar", pattern: /\b(?:gondar|gonder)\b|ጎንደር/i },
  { canonical: "Jimma", pattern: /\b(?:jimma|jima)\b|ጅማ/i },
  { canonical: "Bishoftu", pattern: /\b(?:bishoftu|debre\s*zeit)\b|ቢሾፍቱ/i },
  { canonical: "Dessie", pattern: /\b(?:dessie|desse)\b|ደሴ/i },
  { canonical: "Shashemene", pattern: /\b(?:shashemene|shashamane)\b|ሻሸመኔ/i },
];

function parseCompactAmount(rawNum: string, suffix?: string): number | null {
  const base = Number.parseFloat(rawNum.replace(/,/g, ""));
  if (!Number.isFinite(base) || base <= 0) return null;
  const mult = suffix?.toLowerCase() === "k" ? 1000 : suffix?.toLowerCase() === "m" ? 1_000_000 : 1;
  const val = Math.round(base * mult);
  return val >= 50 && val <= 50_000_000 ? val : null;
}

/**
 * P36.5 Smart Query Parser: extracts inline budget, size, and Addis neighborhood
 * constraints from natural queries like "iphone 13 bole under 70k" or "ጫማ size 42".
 */
export function parseSmartQuery(rawQuery: string): ParsedSmartQuery {
  let text = rawQuery.trim();
  let extractedMinPrice: number | null = null;
  let extractedMaxPrice: number | null = null;
  let extractedLocation: string | null = null;
  let extractedSize: string | null = null;

  if (!text) {
    return {
      cleanedQuery: "",
      extractedMinPrice: null,
      extractedMaxPrice: null,
      extractedLocation: null,
      extractedSize: null,
    };
  }

  // Max price: "under 70000", "below 50k", "<= 5000", "max 20k"
  const maxMatch = text.match(
    /\b(?:under|below|max|less\s+than)\s+(\d+(?:,\d{3})*(?:\.\d+)?)\s*([km])?\s*(?:birr|etb|br|ብር)?\b|(?:<=|<)\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*([km])?/i
  );
  if (maxMatch) {
    const num = maxMatch[1] ?? maxMatch[3];
    const suf = maxMatch[2] ?? maxMatch[4];
    if (num) {
      const val = parseCompactAmount(num, suf);
      if (val !== null) {
        extractedMaxPrice = val;
        text = text.replace(maxMatch[0], " ").trim();
      }
    }
  }

  // Min price: "over 10000", "above 20k", "min 5000", ">= 3000"
  const minMatch = text.match(
    /\b(?:over|above|min|more\s+than)\s+(\d+(?:,\d{3})*(?:\.\d+)?)\s*([km])?\s*(?:birr|etb|br|ብር)?\b|(?:>=|>)\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*([km])?/i
  );
  if (minMatch) {
    const num = minMatch[1] ?? minMatch[3];
    const suf = minMatch[2] ?? minMatch[4];
    if (num) {
      const val = parseCompactAmount(num, suf);
      if (val !== null) {
        extractedMinPrice = val;
        text = text.replace(minMatch[0], " ").trim();
      }
    }
  }

  // Explicit size: "size 42" or "size XL"
  const sizeMatch = text.match(/\bsize\s*[:/\-]?\s*([a-z0-9]{1,5})\b/i);
  if (sizeMatch?.[1]) {
    const rawSize = sizeMatch[1].trim();
    extractedSize = /^(?:xs|s|m|l|xl|xxl|xxxl|2xl|3xl)$/i.test(rawSize)
      ? rawSize.toUpperCase()
      : rawSize;
    text = text.replace(sizeMatch[0], " ").trim();
  }

  // Location extraction only when other search words also exist (so searching "bole" alone still matches captions)
  const remainingWords = text.split(/\s+/).filter(Boolean);
  if (remainingWords.length >= 2) {
    for (const loc of SMART_LOCATIONS) {
      if (loc.pattern.test(text)) {
        const withoutLoc = text
          .replace(loc.pattern, " ")
          .replace(/\b(?:in|at|near|around)\b/gi, " ")
          .replace(/\s+/g, " ")
          .trim();
        if (withoutLoc.length >= 2) {
          extractedLocation = loc.canonical;
          text = withoutLoc;
          break;
        }
      }
    }
  }

  const cleanedQuery = text.replace(/\s+/g, " ").trim();
  return {
    cleanedQuery,
    extractedMinPrice,
    extractedMaxPrice,
    extractedLocation,
    extractedSize,
  };
}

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

function stemEnglishToken(tok: string): string | null {
  if (!/^[a-z]{4,}$/.test(tok)) return null;
  if (tok.endsWith("ies") && tok.length > 5) return `${tok.slice(0, -3)}y`;
  if (tok.endsWith("es") && /(?:sh|ch|x|z|s)es$/.test(tok)) return tok.slice(0, -2);
  if (tok.endsWith("s") && !tok.endsWith("ss") && tok !== "shoes" && tok !== "cars" && tok !== "phones") {
    return tok.slice(0, -1);
  }
  return null;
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
    const variants = new Set<string>([clean]);
    const syns = SYNONYM_MAP[clean];
    if (syns) {
      for (const s of syns) variants.add(s);
    }
    const stemmed = stemEnglishToken(clean);
    if (stemmed) variants.add(stemmed);
    return Array.from(variants);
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

      if (bestGroupScore === 0) return -1;
      textScore += bestGroupScore;
    }
  }

  const availabilityBoost = item.status === "available" ? 25 : 0;
  const priceDropBoost = item.priceDropPercent ? 6 : 0;

  let freshnessBoost = 0;
  if (item.postedAt) {
    const ageDays = Math.max(0, (nowMs - Date.parse(item.postedAt)) / (1000 * 60 * 60 * 24));
    if (Number.isFinite(ageDays)) {
      freshnessBoost = Math.max(0, 15 * Math.exp(-ageDays / 21));
    }
  }

  const views = parseViewsCount(item.viewsRaw);
  const popularityBoost = views > 0 ? Math.min(12, Math.log10(views + 1) * 3) : 0;

  return textScore + availabilityBoost + priceDropBoost + freshnessBoost + popularityBoost;
}

export function buildFacets(scopeItems: CatalogItem[]): SearchFacets {
  const sectorMap = new Map<PostType, number>();
  const modeMap = new Map<string, number>();
  const catMap = new Map<Category, number>();
  const shopMap = new Map<string, number>();
  const locMap = new Map<string, number>();
  const cityMap = new Map<string, number>();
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
    const inferredCity = inferItemCity(item);
    if (inferredCity) {
      cityMap.set(inferredCity, (cityMap.get(inferredCity) ?? 0) + 1);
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
      .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)),
    locations: Array.from(locMap.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)),
    cities: Array.from(cityMap.entries())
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

/**
 * P36.5 MongoDB Push-Down fast count & pagination path for 500K-channel scale.
 * Used when querying MongoDB with exact structured filters beyond the warm cache window.
 */
async function tryMongoPushdownTotalCount(
  match: Record<string, unknown>
): Promise<number | null> {
  try {
    const db = await getMongoDb();
    if (!db) return null;
    return await db.collection("products").countDocuments(match);
  } catch {
    return null;
  }
}

const EXPLICIT_TEXT_SECTOR_QUERY_REGEX =
  /\b(?:job|jobs|vacancy|vacancies|hiring|career|careers|salary|remote|internship|scholarship|fellowship|grant|opportunity|opportunities|course|training|bootcamp|tutor)\b|ስራ|ቅጥር|ስኮላርሺፕ|ኮርስ/i;

const NON_SHOPPING_SECTORS = new Set(["job", "opportunity", "education"]);

/**
 * UI-1.3: Sliding-window Cross-Shop Diversity Interleaver.
 * Ensures no single Telegram channel dominates consecutive cards or 2 rows in global "All" browse,
 * while gracefully relaxing the window if fewer distinct channels remain so zero items are lost.
 */
export function interleaveDiverseCatalog<T extends { item: CatalogItem; score: number }>(
  entries: T[],
  windowSize = 6
): T[] {
  if (entries.length <= 2) return entries;

  const remaining = [...entries];
  const output: T[] = [];
  const recentChannels: string[] = [];

  while (remaining.length > 0) {
    let pickIdx = -1;
    const lookback = Math.min(windowSize, recentChannels.length);

    for (let w = lookback; w >= 1 && pickIdx === -1; w--) {
      const blocked = new Set(recentChannels.slice(-w));
      const scanCap = Math.min(remaining.length, 48);
      for (let i = 0; i < scanCap; i++) {
        const ch = remaining[i]!.item.channel;
        if (!blocked.has(ch)) {
          pickIdx = i;
          break;
        }
      }
    }

    if (pickIdx === -1) pickIdx = 0;
    const [picked] = remaining.splice(pickIdx, 1);
    if (!picked) break;
    output.push(picked);
    recentChannels.push(picked.item.channel);
    if (recentChannels.length > windowSize * 2) {
      recentChannels.shift();
    }
  }

  return output;
}

export async function searchCatalog(params: SearchQuery = {}): Promise<SearchResponse> {
  const shopScope =
    params.shop && params.shop !== "all" ? params.shop.trim().toLowerCase() : undefined;

  const { items: allItems, shops, dataSource, dbError } = await loadCatalog(shopScope);
  const facets = buildFacets(allItems);

  const rawQ = params.q?.trim() ?? "";
  const smart = parseSmartQuery(rawQ);
  const tokenGroups = expandTokens(smart.cleanedQuery);

  const sector =
    params.sector && params.sector !== "all"
      ? normalizePostType(params.sector)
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
    params.size && params.size !== "all"
      ? params.size.trim()
      : smart.extractedSize;
  const location =
    params.location && params.location !== "all"
      ? params.location.trim()
      : smart.extractedLocation;
  const preferredCity = normalizeCityParam(params.city);
  const strictCity = Boolean(params.strictCity && preferredCity);
  const availableOnly = Boolean(params.availableOnly);
  const minPrice =
    typeof params.minPrice === "number" && Number.isFinite(params.minPrice)
      ? params.minPrice
      : smart.extractedMinPrice;
  const maxPrice =
    typeof params.maxPrice === "number" && Number.isFinite(params.maxPrice)
      ? params.maxPrice
      : smart.extractedMaxPrice;

  const effectiveSort: SortMode =
    params.sort ?? (rawQ.length > 0 ? "relevance" : "newest");
  const limit = Math.max(1, Math.min(60, Math.floor(params.limit ?? 24)));

  const requestedPage =
    typeof params.page === "number" && Number.isFinite(params.page) && params.page >= 1
      ? Math.floor(params.page)
      : null;
  const cursor =
    requestedPage !== null
      ? (requestedPage - 1) * limit
      : Math.max(0, Math.floor(params.cursor ?? 0));

  const nowMs = Date.now();
  const scored: Array<{ item: CatalogItem; score: number; localMatch: boolean }> = [];
  const explicitTextQuery = Boolean(rawQ && EXPLICIT_TEXT_SECTOR_QUERY_REGEX.test(rawQ));
  const shoppingDefaultMode = !shopScope && !sector && !explicitTextQuery;

  // Phase 3: Hybrid BGE-M3 multilingual vector search (lazily loaded ONLY on text queries so browse pages stay 0-overhead!)
  let queryVector: number[] | null = null;
  let embeddingsMap: Map<string, number[]> | null = null;
  if (rawQ.length >= 3 && isVectorSearchConfigured()) {
    const [vec, map] = await Promise.all([
      embedQueryVector(rawQ),
      loadCatalogEmbeddings(1200),
    ]);
    if (vec && map.size > 0) {
      queryVector = vec;
      embeddingsMap = map;
    }
  }

  for (const item of allItems) {
    const itemSector = item.postType ?? "product";
    if (sector && itemSector !== sector) continue;
    // UI-1.2: Default "All" view is clean visual shopping — hide Jobs, Opportunities, Education & text-only notices unless explicitly asked!
    if (shoppingDefaultMode) {
      if (NON_SHOPPING_SECTORS.has(itemSector) || item.images.length === 0) {
        continue;
      }
    }
    // Keep Shopping photo grid strictly visual (skip broken/imageless physical product posts)
    if (sector === "product" && item.images.length === 0) continue;
    if (mode && (item.employmentType ?? "").toLowerCase() !== mode) continue;
    if (category && item.category !== category) continue;
    if (size && (item.size ?? "").toLowerCase() !== size.toLowerCase()) continue;
    if (location && (item.location ?? "").toLowerCase() !== location.toLowerCase()) continue;
    const itemCity = preferredCity ? inferItemCity(item) : null;
    const localMatch = Boolean(preferredCity && itemCity === preferredCity);
    if (strictCity && !localMatch) continue;
    if (availableOnly && item.status === "sold") continue;
    if (minPrice !== null && (item.priceETB === null || item.priceETB < minPrice)) {
      continue;
    }
    if (
      maxPrice !== null &&
      maxPrice > 0 &&
      (item.priceETB === null || item.priceETB > maxPrice)
    ) {
      continue;
    }

    let score = scoreItem(item, tokenGroups, nowMs);
    const semanticBoost = rawQ ? scoreSemanticIntent(item, rawQ) : 0;
    const itemEmbedding = embeddingsMap?.get(item.id) ?? item.embedding;
    const vectorBoost = queryVector
      ? scoreVectorSimilarity(itemEmbedding, queryVector)
      : 0;
    const combinedSemantic = semanticBoost + vectorBoost;
    if (score < 0) {
      // Allow high-confidence conceptual or multilingual vector matches
      if (combinedSemantic >= 18) {
        score = combinedSemantic;
      } else {
        continue;
      }
    } else if (combinedSemantic > 0) {
      score += combinedSemantic;
    }
    if (localMatch) {
      score += 45;
    }

    scored.push({ item, score, localMatch });
  }

  scored.sort((a, b) => {
    // Respect merchant-pinned listings first on their own /s/[shop] storefront
    if (shopScope && (effectiveSort === "newest" || effectiveSort === "relevance")) {
      const pinDiff = Number(b.item.pinned === true) - Number(a.item.pinned === true);
      if (pinDiff !== 0) return pinDiff;
    }
    // Local-first Ethiopian city boost when shopper selects a city (e.g. Hawassa / Harar)
    if (
      preferredCity &&
      !strictCity &&
      (effectiveSort === "newest" || effectiveSort === "relevance")
    ) {
      const localDiff = Number(b.localMatch) - Number(a.localMatch);
      if (localDiff !== 0) return localDiff;
    }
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

  // UI-1.3: Mix shops cleanly across rows in global "All" / multi-shop browse so 1 shop never dominates 2 rows
  let ordered = scored;
  if (!shopScope && (effectiveSort === "newest" || effectiveSort === "relevance")) {
    if (preferredCity && !strictCity) {
      const locals = scored.filter((entry) => entry.localMatch);
      const others = scored.filter((entry) => !entry.localMatch);
      ordered = [
        ...interleaveDiverseCatalog(locals, 6),
        ...interleaveDiverseCatalog(others, 6),
      ];
    } else {
      ordered = interleaveDiverseCatalog(scored, 6);
    }
  }

  // Stage 2: 100,000+ listing DB pushdown path — activates automatically once the catalog
  // reaches the 2,000-doc RAM window ceiling so older listings, deep pages, and exact totals never truncate!
  let total = ordered.length;
  let effectiveFacets = facets;
  let pageItems = ordered
    .slice(cursor, cursor + limit)
    .map((entry) => stripClientItem(entry.item));

  const hitRamWindowCeiling =
    dataSource === "mongodb" &&
    !dbError &&
    allItems.length >= (shopScope ? 250 : 2000);

  if (hitRamWindowCeiling) {
    const activeHandles = shops.map((s) => s.channel);
    const needDbPage =
      cursor + limit > ordered.length ||
      (rawQ.length >= 2 && ordered.length < limit) ||
      Boolean(category || sector || minPrice !== null || maxPrice !== null || location || size);

    const [dbFacets, dbPage] = await Promise.all([
      loadMongoFacetsSummary(shopScope, activeHandles),
      needDbPage
        ? queryMongoCatalogPage({
            filterInput: {
              tokenGroups,
              sector,
              shoppingDefaultMode,
              mode,
              category,
              shopScope,
              size,
              location,
              availableOnly,
              minPrice,
              maxPrice,
              activeHandles,
            },
            sort: effectiveSort,
            skip: cursor,
            limit,
          })
        : Promise.resolve(null),
    ]);

    if (dbFacets) {
      effectiveFacets = {
        ...facets,
        ...dbFacets,
      };
    }

    if (dbPage && dbPage.total >= ordered.length) {
      total = dbPage.total;
      if (dbPage.items.length > 0 && (cursor + limit > ordered.length || dbPage.total > ordered.length)) {
        pageItems = dbPage.items;
      }
    } else if (!rawQ && !sector && !category && !shopScope && !availableOnly) {
      const exact = await tryMongoPushdownTotalCount({
        isProduct: { $ne: false },
        archived: { $ne: true },
      });
      if (typeof exact === "number" && exact > total) {
        total = exact;
      }
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(Math.floor(cursor / limit) + 1, totalPages);
  const safeCursor = (safePage - 1) * limit;
  if (safeCursor !== cursor && pageItems.length === 0 && ordered.length > 0) {
    pageItems = ordered
      .slice(safeCursor, safeCursor + limit)
      .map((entry) => stripClientItem(entry.item));
  }
  const nextCursor =
    safeCursor + pageItems.length < total ? safeCursor + pageItems.length : null;

  return {
    items: pageItems,
    total,
    page: safePage,
    totalPages,
    limit,
    cursor: safeCursor,
    nextCursor,
    hasMore: nextCursor !== null,
    sort: effectiveSort,
    facets: effectiveFacets,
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

  // Matching brands
  const brandCounts = new Map<string, number>();
  for (const item of items) {
    if (item.brand) {
      brandCounts.set(item.brand, (brandCounts.get(item.brand) ?? 0) + 1);
    }
  }
  for (const [brand, count] of brandCounts.entries()) {
    if (brand.toLowerCase().includes(q)) {
      pushUnique({
        type: "brand",
        label: brand,
        value: brand,
        meta: `${count} items`,
      });
    }
  }

  // Matching shops
  const cleanShopQ = q.replace(/^@/, "");
  for (const shop of shops) {
    if (
      shop.channel.includes(cleanShopQ) ||
      shop.name.toLowerCase().includes(cleanShopQ)
    ) {
      pushUnique({
        type: "shop",
        label: `@${shop.channel}`,
        value: shop.channel,
        meta: `${shop.availableCount} available`,
      });
    }
  }

  // Matching item titles (including Amharic / transliteration expansion)
  const tokenGroups = expandTokens(q);
  const nowMs = Date.now();
  const titleHits = items
    .map((item) => ({ item, score: scoreItem(item, tokenGroups, nowMs) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  for (const { item } of titleHits) {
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

  return suggestions;
}
