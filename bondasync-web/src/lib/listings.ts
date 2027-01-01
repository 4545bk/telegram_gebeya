import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  clearMemoryCache,
  getCacheBackendMode,
  getCachedJson,
  setCachedJson,
} from "./cache";
import { getMongoDb } from "./mongo";
import {
  annotateMarketDeals,
  computeFairPriceMeter,
  findCrossShopMatches,
  type CrossShopMatch,
  type FairPriceMeter,
} from "./price-intel";
import { readLocalOverrides } from "./store-actions";
import { computeChannelTrustScore, type TrustTier } from "./trust";

export const POST_TYPES = [
  "product",
  "job",
  "opportunity",
  "real_estate",
  "fitness",
  "service",
  "event",
  "education",
] as const;

export type PostType = (typeof POST_TYPES)[number];

export function normalizePostType(raw: string | null | undefined): PostType {
  const val = (raw ?? "").trim().toLowerCase();
  if ((POST_TYPES as readonly string[]).includes(val)) {
    return val as PostType;
  }
  return "product";
}

export const CATEGORIES = [
  "phones",
  "electronics",
  "fashion",
  "shoes",
  "furniture",
  "cosmetics",
  "cars",
  "toys",
  "home",
  "other",
] as const;

export type Category = (typeof CATEGORIES)[number];
export type Condition = "new" | "used" | "thrift" | "unknown";
export type ListingStatus = "available" | "sold";

const LEGACY_FASHION_SUBS = new Set(["jacket", "pants", "shirt", "dress", "bag"]);

function mapCanonicalCategory(
  rawCategory: string | null | undefined,
  rawSubCategory?: string | null
): { category: Category; subCategory: string | null } {
  const cat = (rawCategory ?? "").trim().toLowerCase();
  const sub = rawSubCategory?.trim().toLowerCase() || null;

  if (LEGACY_FASHION_SUBS.has(cat)) {
    return { category: "fashion", subCategory: sub ?? cat };
  }
  if ((CATEGORIES as readonly string[]).includes(cat)) {
    return { category: cat as Category, subCategory: sub };
  }
  return { category: "other", subCategory: sub };
}

export interface RawIngestRecord {
  aiExtracted?: boolean;
  channel: string;
  messageId: number;
  postUrl: string;
  rawCaption: string;
  postedAt: string | Date | null;
  viewsRaw: string | null;
  images: string[];
  sourcePhotoCount?: number;
  isProduct?: boolean;
  postType?: string | null;
  title?: string | null;
  category?: string;
  subCategory?: string | null;
  size?: string | null;
  brand?: string | null;
  color?: string | null;
  condition?: Condition;
  priceETB?: number | null;
  priceHistory?: Array<{ priceETB: number; recordedAt?: string | Date }>;
  imageHash?: string | null;
  currency?: "ETB";
  phone?: string | null;
  location?: string | null;
  organization?: string | null;
  deadline?: string | null;
  employmentType?: string | null;
  applyUrl?: string | null;
  status?: ListingStatus;
  pinned?: boolean;
  soldReports?: number;
  embedding?: number[] | null;
}

export interface CatalogItem {
  id: string;
  channel: string;
  messageId: number;
  postUrl: string;
  rawCaption: string;
  postedAt: string | null;
  viewsRaw: string | null;
  images: string[];
  sourcePhotoCount: number;
  aiExtracted: boolean;
  postType?: PostType;
  title: string;
  category: Category;
  subCategory: string | null;
  size: string | null;
  brand: string | null;
  color: string | null;
  condition: Condition;
  priceETB: number | null;
  previousPriceETB?: number | null;
  priceDropPercent?: number | null;
  priceHistory?: Array<{ priceETB: number; recordedAt: string }>;
  imageHash?: string | null;
  marketMedianETB?: number | null;
  dealPercentBelowMedian?: number | null;
  currency: "ETB";
  phone: string | null;
  location: string | null;
  organization?: string | null;
  deadline?: string | null;
  employmentType?: string | null;
  applyUrl?: string | null;
  status: ListingStatus;
  pinned?: boolean;
  soldReports: number;
  embedding?: number[] | null;
}

export interface ShopSummary {
  channel: string;
  name: string;
  bio: string | null;
  phone?: string | null;
  location?: string | null;
  deliveryNote?: string | null;
  announcement?: string | null;
  businessHours?: string | null;
  claimed: boolean;
  featured: boolean;
  botConnected: boolean;
  lastActiveAt: string | null;
  totalCount: number;
  availableCount: number;
  soldCount: number;
  minPriceETB: number | null;
  maxPriceETB: number | null;
  previewImage: string | null;
  trustScore?: number;
  trustTier?: TrustTier;
  trustLabel?: string;
}

export interface CatalogLoadResult {
  items: CatalogItem[];
  shops: ShopSummary[];
  dataSource: "mongodb" | "json";
  dbError?: string;
}

const DATA_FILE_PATH = path.resolve(
  process.cwd(),
  "..",
  "bondasync-ingest",
  "data",
  "listings.json"
);

function parseFallbackStatus(caption: string): ListingStatus {
  return /sold\s*out|\bsold\b|ተሽጧል|ተሸጧል/i.test(caption)
    ? "sold"
    : "available";
}

function parseFallbackSize(caption: string): string | null {
  const match = caption.match(/\bsize\s*[:/\-]?\s*([a-z0-9]+(?:[./\-][a-z0-9]+)?)/i);
  if (!match?.[1]) return null;
  const raw = match[1].trim();
  if (/^(xs|s|m|l|xl|xxl|xxxl|2xl|3xl)$/i.test(raw)) {
    return raw.toUpperCase();
  }
  return raw;
}

function parseFallbackPrice(caption: string): number | null {
  const explicit =
    caption.match(/price\s*[:/\-]?\s*(\d{3,6})/i) ??
    caption.match(/(\d{3,6})\s*(?:birr|br\b|etb|ብር)/i);

  if (explicit?.[1]) {
    const val = Number.parseInt(explicit[1], 10);
    if (Number.isFinite(val) && val >= 100 && val <= 200000) return val;
  }

  const stripped = caption
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/(?:\+?251|0)[79]\d{8}/g, " ");
  const bare = stripped.match(/(?<!\d)(\d{3,5})(?!\d)/);
  if (bare?.[1]) {
    const val = Number.parseInt(bare[1], 10);
    if (Number.isFinite(val) && val >= 150 && val <= 100000) return val;
  }

  return null;
}

function parseFallbackPhone(caption: string): string | null {
  const match = caption.match(/(?:\+?251|0)[79]\d{8}/);
  return match?.[0] ?? null;
}

function parseFallbackCategory(caption: string): {
  category: Category;
  subCategory: string | null;
} {
  if (/iphone|samsung|galaxy|redmi|xiaomi|tecno|infinix|pixel|phone|ስልክ/i.test(caption)) {
    return { category: "phones", subCategory: "smartphone" };
  }
  if (/laptop|macbook|hp|dell|lenovo|tv|playstation|ps5|airpods|headphone|speaker|camera/i.test(caption)) {
    return { category: "electronics", subCategory: null };
  }
  if (/sofa|couch|bed|table|chair|wardrobe|desk|furniture|ሶፋ|አልጋ/i.test(caption)) {
    return { category: "furniture", subCategory: null };
  }
  if (/perfume|serum|lipstick|makeup|lotion|cosmetic|skincare/i.test(caption)) {
    return { category: "cosmetics", subCategory: null };
  }
  if (/toyota|vitz|corolla|suzuki|hyundai|car|vehicle|መኪና/i.test(caption)) {
    return { category: "cars", subCategory: null };
  }
  if (/campus|shoe|sneaker|boot|jordan|nike|adidas|converse|vans|ጫማ|size\s*(?:3[5-9]|4[0-6])/i.test(caption)) {
    return { category: "shoes", subCategory: "sneakers" };
  }
  if (/jacket|coat|hoodie|sweater|cardigan|blazer|puffer/i.test(caption)) {
    return { category: "fashion", subCategory: "jacket" };
  }
  if (/jean|pant|trouser|cargo|denim|short/i.test(caption)) {
    return { category: "fashion", subCategory: "pants" };
  }
  if (/dress|skirt|gown/i.test(caption)) {
    return { category: "fashion", subCategory: "dress" };
  }
  if (/bag|backpack|tote|purse/i.test(caption)) {
    return { category: "fashion", subCategory: "bag" };
  }
  if (/shirt|tee|polo|top|blouse|bonda|thrift|ቦንዳ/i.test(caption)) {
    return { category: "fashion", subCategory: null };
  }
  if (/toy|lego|doll|kids/i.test(caption)) {
    return { category: "toys", subCategory: null };
  }
  return { category: "other", subCategory: null };
}

function buildFallbackTitle(
  caption: string,
  size: string | null,
  category: Category,
  messageId: number
): string {
  const firstMeaningfulLine = caption
    .split("\n")
    .map((line) =>
      line
        .replace(/https?:\/\/\S+/gi, "")
        .replace(/[^\p{L}\p{N}\s'&-]/gu, " ")
        .replace(/\s+/g, " ")
        .trim()
    )
    .find(
      (line) =>
        line.length >= 3 &&
        !/^(?:size|price|sold|dm|contact|birr|etb)\b/i.test(line) &&
        !/^\d+$/.test(line)
    );

  if (firstMeaningfulLine) {
    return firstMeaningfulLine.length > 48
      ? `${firstMeaningfulLine.slice(0, 45)}...`
      : firstMeaningfulLine;
  }

  const label =
    category === "other"
      ? "Marketplace Item"
      : `${category.charAt(0).toUpperCase()}${category.slice(1)}`;
  return size ? `${label} · ${size}` : `${label} #${messageId}`;
}

function toIsoDate(val: string | Date | null): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  return val;
}

export function normalizeRecord(raw: RawIngestRecord): CatalogItem {
  const aiExtracted = raw.aiExtracted === true;
  const fallbackCat = parseFallbackCategory(raw.rawCaption);
  const fallbackSize = parseFallbackSize(raw.rawCaption);

  const mappedCat =
    aiExtracted && raw.category
      ? mapCanonicalCategory(raw.category, raw.subCategory)
      : fallbackCat;
  const size = aiExtracted ? (raw.size ?? null) : fallbackSize;
  const priceETB = aiExtracted
    ? (raw.priceETB ?? null)
    : parseFallbackPrice(raw.rawCaption);
  const status: ListingStatus =
    aiExtracted && raw.status ? raw.status : parseFallbackStatus(raw.rawCaption);
  const phone = aiExtracted ? (raw.phone ?? null) : parseFallbackPhone(raw.rawCaption);
  const title =
    aiExtracted && raw.title
      ? raw.title
      : buildFallbackTitle(raw.rawCaption, size, mappedCat.category, raw.messageId);

  const channel = raw.channel.toLowerCase();

  let previousPriceETB: number | null = null;
  let priceDropPercent: number | null = null;
  if (
    typeof priceETB === "number" &&
    priceETB > 0 &&
    Array.isArray(raw.priceHistory) &&
    raw.priceHistory.length >= 2
  ) {
    const priorMax = raw.priceHistory
      .slice(0, -1)
      .map((pt) => pt.priceETB)
      .filter((p): p is number => typeof p === "number" && Number.isFinite(p) && p > priceETB);
    if (priorMax.length > 0) {
      const highestPrior = Math.max(...priorMax);
      const pct = Math.round(((highestPrior - priceETB) / highestPrior) * 100);
      if (pct >= 3 && pct <= 80) {
        previousPriceETB = highestPrior;
        priceDropPercent = pct;
      }
    }
  }

  const LEGACY_R2_DEV_PREFIX =
    "https://pub-5b5339b09d80478aa83686b8a76f5426.r2.dev";
  const r2CdnBase = (
    process.env.NEXT_PUBLIC_R2_CDN_URL?.trim() || "https://cdn.hulutera.com"
  ).replace(/\/+$/, "");
  const normalizedImages = Array.isArray(raw.images)
    ? raw.images.map((img) =>
        typeof img === "string" && img.startsWith(LEGACY_R2_DEV_PREFIX)
          ? `${r2CdnBase}${img.slice(LEGACY_R2_DEV_PREFIX.length)}`
          : img
      )
    : [];

  return {
    id: `${channel}-${raw.messageId}`,
    channel,
    messageId: raw.messageId,
    postUrl: raw.postUrl,
    rawCaption: raw.rawCaption,
    postedAt: toIsoDate(raw.postedAt),
    viewsRaw: raw.viewsRaw,
    images: normalizedImages,
    sourcePhotoCount: raw.sourcePhotoCount ?? raw.images?.length ?? 0,
    aiExtracted,
    postType: normalizePostType(raw.postType),
    title,
    category: mappedCat.category,
    subCategory: mappedCat.subCategory,
    size,
    brand: aiExtracted ? (raw.brand ?? null) : null,
    color: aiExtracted ? (raw.color ?? null) : null,
    condition: aiExtracted && raw.condition ? raw.condition : "unknown",
    priceETB,
    previousPriceETB,
    priceDropPercent,
    priceHistory: Array.isArray(raw.priceHistory)
      ? raw.priceHistory
          .filter((pt) => typeof pt.priceETB === "number" && pt.priceETB > 0)
          .map((pt) => ({
            priceETB: pt.priceETB,
            recordedAt: toIsoDate(pt.recordedAt ?? null) ?? "",
          }))
      : undefined,
    imageHash: typeof raw.imageHash === "string" ? raw.imageHash : null,
    currency: "ETB",
    phone,
    location: aiExtracted ? (raw.location ?? null) : null,
    organization: raw.organization ?? null,
    deadline: raw.deadline ?? null,
    employmentType: raw.employmentType ?? null,
    applyUrl: raw.applyUrl ?? null,
    status,
    pinned: raw.pinned === true,
    soldReports: typeof raw.soldReports === "number" ? raw.soldReports : 0,
    embedding: Array.isArray(raw.embedding) ? raw.embedding : null,
  };
}

export const NON_SHOPPING_CHANNEL_REGEX =
  /(?:jobs?|vacanc|hiring|career|scholarship|freelance_ethio|effoyjobs|hahujobs|elelanjobs|ethiojob|eventsethiopia|gdgaddis|linkupaddis)/i;

export function isShoppingShopChannel(
  channel: string,
  shopItems?: CatalogItem[]
): boolean {
  if (NON_SHOPPING_CHANNEL_REGEX.test(channel)) return false;
  if (shopItems && shopItems.length > 0) {
    const shoppingCount = shopItems.filter((i) => {
      const sec = i.postType ?? "product";
      return sec === "product" || sec === "real_estate";
    }).length;
    if (shoppingCount === 0) return false;
  }
  return true;
}

export function filterShoppingShops(
  shops: ShopSummary[],
  items?: CatalogItem[]
): ShopSummary[] {
  const byChannel = new Map<string, CatalogItem[]>();
  if (items) {
    for (const item of items) {
      const list = byChannel.get(item.channel) ?? [];
      list.push(item);
      byChannel.set(item.channel, list);
    }
  }
  return shops.filter((shop) =>
    isShoppingShopChannel(shop.channel, byChannel.get(shop.channel))
  );
}

export function buildShopSummaries(
  items: CatalogItem[],
  shopMetaMap?: Map<
    string,
    {
      name?: string;
      bio?: string | null;
      phone?: string | null;
      location?: string | null;
      deliveryNote?: string | null;
      announcement?: string | null;
      businessHours?: string | null;
      claimed?: boolean;
      featured?: boolean;
      botConnected?: boolean;
    }
  >
): ShopSummary[] {
  const map = new Map<string, CatalogItem[]>();

  for (const item of items) {
    const list = map.get(item.channel) ?? [];
    list.push(item);
    map.set(item.channel, list);
  }

  return Array.from(map.entries())
    .map(([channel, shopItems]) => {
      const prices = shopItems
        .map((i) => i.priceETB)
        .filter((p): p is number => typeof p === "number");
      const availableCount = shopItems.filter((i) => i.status === "available").length;
      const previewImage =
        shopItems.find((i) => i.status === "available" && i.images[0])?.images[0] ??
        shopItems.find((i) => i.images[0])?.images[0] ??
        null;
      const latestMs = shopItems.reduce((best, item) => {
        const ts = item.postedAt ? Date.parse(item.postedAt) : 0;
        return Number.isFinite(ts) && ts > best ? ts : best;
      }, 0);
      const meta = shopMetaMap?.get(channel);
      const lastActiveAt = latestMs > 0 ? new Date(latestMs).toISOString() : null;
      const trust = computeChannelTrustScore({
        claimed: meta?.claimed === true,
        botConnected: meta?.botConnected === true,
        totalCount: shopItems.length,
        availableCount,
        lastActiveAt,
        items: shopItems,
      });

      return {
        channel,
        name: meta?.name?.trim() || `@${channel}`,
        bio: meta?.bio ?? null,
        phone: meta?.phone ?? null,
        location: meta?.location ?? null,
        deliveryNote: meta?.deliveryNote ?? null,
        announcement: meta?.announcement ?? null,
        businessHours: meta?.businessHours ?? null,
        claimed: meta?.claimed === true,
        featured: meta?.featured === true,
        botConnected: meta?.botConnected === true,
        lastActiveAt,
        totalCount: shopItems.length,
        availableCount,
        soldCount: shopItems.length - availableCount,
        minPriceETB: prices.length > 0 ? Math.min(...prices) : null,
        maxPriceETB: prices.length > 0 ? Math.max(...prices) : null,
        previewImage,
        trustScore: trust.trustScore,
        trustTier: trust.trustTier,
        trustLabel: trust.trustLabel,
      };
    })
    .sort(
      (a, b) =>
        Number(b.featured) - Number(a.featured) ||
        b.availableCount - a.availableCount ||
        b.totalCount - a.totalCount
    );
}

const CATALOG_FRESH_TTL_MS = 180_000; // 3m fresh (ingestion runs every 30m; admin/merchant edits invalidate immediately)
const CATALOG_STALE_TTL_MS = 30 * 60_000; // 30m instant stale-while-revalidate

/**
 * Strips heavy server-only vector embeddings before serializing CatalogItems
 * into RSC HTML payloads or public JSON API responses.
 */
export function stripClientItem(item: CatalogItem): CatalogItem {
  if (!item.embedding) return item;
  const { embedding: _unused, ...rest } = item;
  void _unused;
  return rest;
}

/** Synchronous 0ms peek into the warm in-memory global catalog cache (returns null on cold lambda). */
function peekWarmCatalog(): CatalogLoadResult | null {
  const cached = getCatalogCache().get("__all__");
  if (cached && cached.staleUntil > Date.now() && !cached.data.dbError) {
    return cached.data;
  }
  return null;
}

interface CatalogCacheEntry {
  freshUntil: number;
  staleUntil: number;
  data: CatalogLoadResult;
}

declare global {
  // eslint-disable-next-line no-var
  var __tgCatalogCache: Map<string, CatalogCacheEntry> | undefined;
  // eslint-disable-next-line no-var
  var __tgCatalogInFlight: Map<string, Promise<CatalogLoadResult>> | undefined;
  // eslint-disable-next-line no-var
  var __tgEmbeddingsCache:
    | { expiresAt: number; data: Map<string, number[]> }
    | undefined;
  // eslint-disable-next-line no-var
  var __tgEmbeddingsInFlight: Promise<Map<string, number[]>> | undefined;
}

function getCatalogCache() {
  if (!globalThis.__tgCatalogCache) {
    globalThis.__tgCatalogCache = new Map();
  }
  return globalThis.__tgCatalogCache;
}

function getCatalogInFlight() {
  if (!globalThis.__tgCatalogInFlight) {
    globalThis.__tgCatalogInFlight = new Map();
  }
  return globalThis.__tgCatalogInFlight;
}

export function invalidateCatalogCache(): void {
  globalThis.__tgCatalogCache?.clear();
  globalThis.__tgCatalogInFlight?.clear();
  globalThis.__tgEmbeddingsCache = undefined;
  globalThis.__tgEmbeddingsInFlight = undefined;
  clearMemoryCache();
}

/**
 * Lazily loads compact product embedding vectors ONLY when a user runs a text search query
 * and vector search is configured. Keeping embeddings out of `loadCatalog()` cuts MongoDB
 * Atlas wire transfer by ~80-90% on Home, Categories, Shops, Trending, and City pages!
 */
export async function loadCatalogEmbeddings(
  timeoutMs = 1500
): Promise<Map<string, number[]>> {
  const now = Date.now();
  const cached = globalThis.__tgEmbeddingsCache;
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  if (!globalThis.__tgEmbeddingsInFlight) {
    globalThis.__tgEmbeddingsInFlight = (async () => {
      const map = new Map<string, number[]>();
      try {
        const db = await getMongoDb();
        if (!db) return map;
        const docs = await db
          .collection<{ channel?: string; messageId?: number; embedding?: number[] }>(
            "products"
          )
          .find(
            {
              isProduct: { $ne: false },
              archived: { $ne: true },
              "embedding.0": { $exists: true },
            },
            {
              projection: { channel: 1, messageId: 1, embedding: 1, _id: 0 },
              maxTimeMS: timeoutMs,
            }
          )
          .limit(2000)
          .toArray();

        for (const doc of docs) {
          if (
            doc.channel &&
            typeof doc.messageId === "number" &&
            Array.isArray(doc.embedding) &&
            doc.embedding.length > 0
          ) {
            map.set(`${doc.channel.toLowerCase()}-${doc.messageId}`, doc.embedding);
          }
        }
        globalThis.__tgEmbeddingsCache = {
          expiresAt: Date.now() + 15 * 60_000,
          data: map,
        };
      } catch {
        // Non-fatal: lexical + Amharic semantic search still works instantly
      } finally {
        globalThis.__tgEmbeddingsInFlight = undefined;
      }
      return map;
    })();
  }

  // Bound wait so a slow cold Atlas vector scan never blocks search UX
  return Promise.race([
    globalThis.__tgEmbeddingsInFlight,
    new Promise<Map<string, number[]>>((resolve) =>
      setTimeout(() => resolve(cached?.data ?? new Map()), timeoutMs)
    ),
  ]);
}

async function fetchCatalogFresh(
  targetChannel: string | undefined,
  cacheKey: string
): Promise<CatalogLoadResult> {
  const cache = getCatalogCache();
  let db = null;
  let dbError: string | undefined;
  try {
    db = await getMongoDb();
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : "Database connection failed";
    dbError = rawMsg.replace(/mongodb(\+srv)?:\/\/[^@\s]+@/gi, "mongodb$1://***@");
    console.error("[bondasync-web] MongoDB connection error:", dbError);
  }

  if (db) {
    try {
      const shopsCol = db.collection<{
        telegramHandle: string;
        name?: string;
        bio?: string | null;
        phone?: string | null;
        location?: string | null;
        deliveryNote?: string | null;
        announcement?: string | null;
        businessHours?: string | null;
        claimed?: boolean;
        featured?: boolean;
        syncMode?: string;
        botConnected?: boolean;
        isActive?: boolean;
      }>("shops");

      const productsCol = db.collection<RawIngestRecord>("products");

      // Run shops + products queries IN PARALLEL with slim field projection (cuts Atlas RTT in half!)
      const [activeShops, rawDocs] = await Promise.all([
        shopsCol
          .find(
            {
              isActive: { $ne: false },
              ...(targetChannel ? { telegramHandle: targetChannel } : {}),
            },
            {
              projection: {
                telegramHandle: 1,
                name: 1,
                bio: 1,
                phone: 1,
                location: 1,
                deliveryNote: 1,
                announcement: 1,
                businessHours: 1,
                claimed: 1,
                featured: 1,
                syncMode: 1,
                botConnected: 1,
              },
            }
          )
          .toArray(),
        productsCol
          .find(
            {
              ...(targetChannel ? { channel: targetChannel } : {}),
              isProduct: { $ne: false },
              archived: { $ne: true },
            },
            {
              projection: {
                aiExtracted: 1,
                channel: 1,
                messageId: 1,
                postUrl: 1,
                rawCaption: 1,
                postedAt: 1,
                viewsRaw: 1,
                images: 1,
                sourcePhotoCount: 1,
                postType: 1,
                title: 1,
                category: 1,
                subCategory: 1,
                size: 1,
                brand: 1,
                color: 1,
                condition: 1,
                priceETB: 1,
                priceHistory: 1,
                imageHash: 1,
                currency: 1,
                phone: 1,
                location: 1,
                organization: 1,
                deadline: 1,
                employmentType: 1,
                applyUrl: 1,
                status: 1,
                pinned: 1,
                soldReports: 1,
              },
            }
          )
          .sort({ postedAt: -1, messageId: -1 })
          .limit(targetChannel ? 250 : 2000)
          .toArray(),
      ]);

      const activeHandles = new Set(activeShops.map((s) => s.telegramHandle.toLowerCase()));
      const shopMetaMap = new Map(
        activeShops.map((s) => [
          s.telegramHandle.toLowerCase(),
          {
            name: s.name,
            bio: s.bio ?? null,
            phone: s.phone ?? null,
            location: s.location ?? null,
            deliveryNote: s.deliveryNote ?? null,
            announcement: s.announcement ?? null,
            businessHours: s.businessHours ?? null,
            claimed: s.claimed === true,
            featured: s.featured === true,
            botConnected: s.botConnected === true || s.syncMode === "bot",
          },
        ])
      );

      if (activeHandles.size === 0) {
        return { items: [], shops: [], dataSource: "mongodb" };
      }

      const docs = targetChannel
        ? rawDocs
        : rawDocs.filter((d) => activeHandles.has(String(d.channel ?? "").toLowerCase()));

      const items = annotateMarketDeals(docs.map(normalizeRecord));
      const result: CatalogLoadResult = {
        items,
        shops: buildShopSummaries(items, shopMetaMap),
        dataSource: "mongodb",
      };
      const now = Date.now();
      cache.set(cacheKey, {
        freshUntil: now + CATALOG_FRESH_TTL_MS,
        staleUntil: now + CATALOG_STALE_TTL_MS,
        data: result,
      });
      // Only serialize to distributed Redis when Upstash is actually configured;
      // local RAM is already populated in `cache` above without burning CPU on multi-MB JSON.stringify!
      if (getCacheBackendMode() === "upstash_redis") {
        void setCachedJson(`catalog:v1:${cacheKey}`, result, 180);
      }
      return result;
    } catch (error) {
      dbError = error instanceof Error ? error.message : "Database query failed";
      console.error("[bondasync-web] MongoDB query error:", dbError);
    }
  }

  if (dbError) {
    return { items: [], shops: [], dataSource: "mongodb", dbError };
  }

  // Local JSON fallback (when MONGODB_URI is not yet configured)
  try {
    const [content, overrides] = await Promise.all([
      readFile(DATA_FILE_PATH, "utf-8"),
      readLocalOverrides(),
    ]);
    const parsed = JSON.parse(content) as RawIngestRecord[];
    if (!Array.isArray(parsed)) {
      return { items: [], shops: [], dataSource: "json" };
    }

    const items = parsed
      .map(normalizeRecord)
      .filter((item) => {
        if (overrides.removedShops[item.channel]) return false;
        if (targetChannel && item.channel !== targetChannel) return false;
        return true;
      })
      .map((item) => {
        const localSold = overrides.soldProductIds[item.id];
        if (!localSold) return item;
        return {
          ...item,
          status: "sold" as const,
          soldReports: Math.max(item.soldReports, localSold.reports),
        };
      })
      .sort((a, b) => {
        const timeA = a.postedAt ? Date.parse(a.postedAt) : 0;
        const timeB = b.postedAt ? Date.parse(b.postedAt) : 0;
        if (timeB !== timeA) return timeB - timeA;
        return b.messageId - a.messageId;
      });

    const annotated = annotateMarketDeals(items);
    const jsonResult: CatalogLoadResult = {
      items: annotated,
      shops: buildShopSummaries(annotated),
      dataSource: "json",
    };
    const now = Date.now();
    cache.set(cacheKey, {
      freshUntil: now + CATALOG_FRESH_TTL_MS,
      staleUntil: now + CATALOG_STALE_TTL_MS,
      data: jsonResult,
    });
    return jsonResult;
  } catch {
    return { items: [], shops: [], dataSource: "json" };
  }
}

export async function loadCatalog(filterChannel?: string): Promise<CatalogLoadResult> {
  const targetChannel = filterChannel?.trim().toLowerCase();
  const cacheKey = targetChannel || "__all__";
  const cache = getCatalogCache();
  const inFlight = getCatalogInFlight();
  const now = Date.now();
  const cached = cache.get(cacheKey);

  // 1. Fresh hit: instant <1ms return
  if (cached && cached.freshUntil > now && !cached.data.dbError) {
    return cached.data;
  }

  // 1b. Shop fast-path: if requesting a single /s/[shop] and global "__all__" catalog is already warm,
  // slice instantly in <1ms instead of waiting 2.5s for an extra Atlas round-trip!
  if (targetChannel) {
    const globalCached = cache.get("__all__");
    if (globalCached && globalCached.staleUntil > now && !globalCached.data.dbError) {
      const shopSummary = globalCached.data.shops.find(
        (s) => s.channel === targetChannel
      );
      if (shopSummary) {
        const shopItems = globalCached.data.items.filter(
          (i) => i.channel === targetChannel
        );
        return {
          items: shopItems,
          shops: [shopSummary],
          dataSource: globalCached.data.dataSource,
        };
      }
    }
  }

  // 2. Stale-While-Revalidate hit: instant <1ms return + 1 deduplicated background refresh!
  if (cached && cached.staleUntil > now && !cached.data.dbError) {
    if (!inFlight.has(cacheKey)) {
      const bg = fetchCatalogFresh(targetChannel, cacheKey).finally(() => {
        inFlight.delete(cacheKey);
      });
      inFlight.set(cacheKey, bg);
    }
    return cached.data;
  }

  // 3. Deduplicate concurrent cold starts
  const existingPromise = inFlight.get(cacheKey);
  if (existingPromise) {
    return existingPromise;
  }

  const distributedHit = await getCachedJson<CatalogLoadResult>(`catalog:v1:${cacheKey}`);
  if (distributedHit && !distributedHit.dbError) {
    cache.set(cacheKey, {
      freshUntil: now + CATALOG_FRESH_TTL_MS,
      staleUntil: now + CATALOG_STALE_TTL_MS,
      data: distributedHit,
    });
    return distributedHit;
  }

  const promise = fetchCatalogFresh(targetChannel, cacheKey).finally(() => {
    inFlight.delete(cacheKey);
  });
  inFlight.set(cacheKey, promise);
  return promise;
}

export interface ProductDetailResult {
  item: CatalogItem | null;
  shop: ShopSummary | null;
  similarItems: CatalogItem[];
  priceMeter?: FairPriceMeter | null;
  crossShopMatches?: CrossShopMatch[];
  dataSource: "mongodb" | "json";
}

function pickSimilarItems(
  target: CatalogItem,
  pool: CatalogItem[],
  limit = 6
): CatalogItem[] {
  const candidates = pool.filter(
    (entry) =>
      entry.id !== target.id &&
      entry.images.length > 0 &&
      (entry.category === target.category || entry.channel === target.channel)
  );

  const scored = candidates.map((entry) => {
    let score = 0;
    if (entry.category === target.category) score += 100;
    if (entry.subCategory && target.subCategory && entry.subCategory === target.subCategory) {
      score += 35;
    }
    if (entry.status === "available") score += 40;
    if (entry.channel !== target.channel) score += 15; // encourage cross-shop discovery
    if (entry.brand && target.brand && entry.brand.toLowerCase() === target.brand.toLowerCase()) {
      score += 20;
    }
    if (entry.priceETB !== null && target.priceETB !== null) {
      const ratio = Math.abs(entry.priceETB - target.priceETB) / Math.max(target.priceETB, 1);
      if (ratio <= 0.4) score += 15;
    }
    return { entry, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.entry);
}

export async function loadProductWithSimilar(
  rawChannel: string,
  messageId: number
): Promise<ProductDetailResult> {
  const channel = rawChannel.trim().toLowerCase();
  if (!channel || !Number.isInteger(messageId) || messageId <= 0) {
    return { item: null, shop: null, similarItems: [], dataSource: "mongodb" };
  }

  // Instant <1ms synchronous warm-cache fast-path: avoids MongoDB entirely when RAM cache is warm!
  // On a COLD serverless lambda, skip downloading all 2,000 docs and jump straight to the targeted 1-doc query (~80ms).
  const warmCatalog = peekWarmCatalog();
  if (warmCatalog && warmCatalog.items.length > 0) {
    const cachedItem = warmCatalog.items.find(
      (entry) => entry.channel === channel && entry.messageId === messageId
    );
    if (cachedItem) {
      const cachedShop =
        warmCatalog.shops.find((s) => s.channel === channel) ?? null;
      const similarItems = pickSimilarItems(cachedItem, warmCatalog.items, 8).map(
        stripClientItem
      );
      const priceMeter = computeFairPriceMeter(cachedItem, warmCatalog.items);
      const crossShopMatches = findCrossShopMatches(cachedItem, warmCatalog.items, 4);
      return {
        item: stripClientItem(cachedItem),
        shop: cachedShop,
        similarItems,
        priceMeter,
        crossShopMatches,
        dataSource: warmCatalog.dataSource,
      };
    }
  }

  let db = null;
  try {
    db = await getMongoDb();
  } catch (error) {
    console.error("[bondasync-web] MongoDB error in loadProductWithSimilar:", error);
  }

  if (db) {
    try {
      const shopsCol = db.collection<{
        telegramHandle: string;
        name?: string;
        bio?: string | null;
        phone?: string | null;
        location?: string | null;
        deliveryNote?: string | null;
        announcement?: string | null;
        businessHours?: string | null;
        claimed?: boolean;
        featured?: boolean;
        syncMode?: string;
        botConnected?: boolean;
        isActive?: boolean;
      }>("shops");
      const productsCol = db.collection<RawIngestRecord>("products");

      const [shopDoc, rawDoc] = await Promise.all([
        shopsCol.findOne({
          telegramHandle: channel,
          isActive: { $ne: false },
        }),
        productsCol.findOne(
          {
            channel,
            messageId,
            isProduct: { $ne: false },
            archived: { $ne: true },
          },
          { projection: { embedding: 0 } }
        ),
      ]);

      if (!rawDoc || (shopDoc && shopDoc.isActive === false)) {
        return { item: null, shop: null, similarItems: [], dataSource: "mongodb" };
      }

      const item = stripClientItem(normalizeRecord(rawDoc));

      const [shopDocs, categoryDocs] = await Promise.all([
        productsCol
          .find(
            { channel, isProduct: { $ne: false }, archived: { $ne: true } },
            { projection: { embedding: 0 } }
          )
          .sort({ postedAt: -1, messageId: -1 })
          .limit(36)
          .toArray(),
        productsCol
          .find(
            {
              isProduct: { $ne: false },
              archived: { $ne: true },
              $or: [
                { category: item.category },
                ...(item.category === "fashion"
                  ? [{ category: { $in: ["jacket", "pants", "shirt", "dress", "bag"] } }]
                  : []),
              ],
            },
            { projection: { embedding: 0 } }
          )
          .sort({ postedAt: -1, messageId: -1 })
          .limit(24)
          .toArray(),
      ]);

      const shopItems = shopDocs.map(normalizeRecord);
      const shopMetaMap = new Map([
        [
          channel,
          {
            name: shopDoc?.name,
            bio: shopDoc?.bio ?? null,
            phone: shopDoc?.phone ?? null,
            location: shopDoc?.location ?? null,
            deliveryNote: shopDoc?.deliveryNote ?? null,
            announcement: shopDoc?.announcement ?? null,
            businessHours: shopDoc?.businessHours ?? null,
            claimed: shopDoc?.claimed === true,
            featured: shopDoc?.featured === true,
            botConnected:
              shopDoc?.botConnected === true || shopDoc?.syncMode === "bot",
          },
        ],
      ]);
      const shopSummary = buildShopSummaries(shopItems, shopMetaMap)[0] ?? null;

      const combinedPool = Array.from(
        new Map(
          [...categoryDocs.map(normalizeRecord), ...shopItems].map((p) => [p.id, p])
        ).values()
      );
      const similarItems = pickSimilarItems(item, combinedPool, 6).map(stripClientItem);
      const priceMeter = computeFairPriceMeter(item, combinedPool);
      const crossShopMatches = findCrossShopMatches(item, combinedPool, 4);

      return {
        item,
        shop: shopSummary,
        similarItems,
        priceMeter,
        crossShopMatches,
        dataSource: "mongodb",
      };
    } catch (error) {
      console.error("[bondasync-web] Query error in loadProductWithSimilar:", error);
      return { item: null, shop: null, similarItems: [], dataSource: "mongodb" };
    }
  }

  // Fallback to local JSON catalog
  const catalog = await loadCatalog();
  const item =
    catalog.items.find(
      (entry) => entry.channel === channel && entry.messageId === messageId
    ) ?? null;

  if (!item) {
    return { item: null, shop: null, similarItems: [], dataSource: catalog.dataSource };
  }

  const shop = catalog.shops.find((s) => s.channel === channel) ?? null;
  const similarItems = pickSimilarItems(item, catalog.items, 6);
  const priceMeter = computeFairPriceMeter(item, catalog.items);
  const crossShopMatches = findCrossShopMatches(item, catalog.items, 4);

  return {
    item,
    shop,
    similarItems,
    priceMeter,
    crossShopMatches,
    dataSource: catalog.dataSource,
  };
}
