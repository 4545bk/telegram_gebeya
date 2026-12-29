import { readFile } from "node:fs/promises";
import path from "node:path";
import { getMongoDb } from "./mongo";
import { readLocalOverrides } from "./store-actions";

export type Category =
  | "jacket"
  | "shoes"
  | "pants"
  | "shirt"
  | "dress"
  | "bag"
  | "other";

export type Condition = "new" | "thrift" | "unknown";
export type ListingStatus = "available" | "sold";

interface RawIngestRecord {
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
  title?: string | null;
  category?: Category;
  size?: string | null;
  brand?: string | null;
  color?: string | null;
  condition?: Condition;
  priceETB?: number | null;
  phone?: string | null;
  location?: string | null;
  status?: ListingStatus;
  soldReports?: number;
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
  title: string;
  category: Category;
  size: string | null;
  brand: string | null;
  color: string | null;
  condition: Condition;
  priceETB: number | null;
  phone: string | null;
  location: string | null;
  status: ListingStatus;
  soldReports: number;
}

export interface ShopSummary {
  channel: string;
  name: string;
  bio: string | null;
  claimed: boolean;
  totalCount: number;
  availableCount: number;
  soldCount: number;
  minPriceETB: number | null;
  maxPriceETB: number | null;
  previewImage: string | null;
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

function parseFallbackCategory(caption: string): Category {
  if (/campus|shoe|sneaker|boot|jordan|nike|adidas|converse|vans|size\s*(?:3[5-9]|4[0-6])/i.test(caption)) {
    return "shoes";
  }
  if (/jacket|coat|hoodie|sweater|cardigan|blazer|puffer/i.test(caption)) {
    return "jacket";
  }
  if (/jean|pant|trouser|cargo|denim|short/i.test(caption)) {
    return "pants";
  }
  if (/dress|skirt|gown/i.test(caption)) {
    return "dress";
  }
  if (/bag|backpack|tote|purse/i.test(caption)) {
    return "bag";
  }
  if (/shirt|tee|polo|top|blouse/i.test(caption)) {
    return "shirt";
  }
  return "other";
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
      ? "Bonda Find"
      : `${category.charAt(0).toUpperCase()}${category.slice(1)}`;
  return size ? `${label} · Size ${size}` : `${label} #${messageId}`;
}

function toIsoDate(val: string | Date | null): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  return val;
}

function normalizeRecord(raw: RawIngestRecord): CatalogItem {
  const aiExtracted = raw.aiExtracted === true;
  const fallbackCategory = parseFallbackCategory(raw.rawCaption);
  const fallbackSize = parseFallbackSize(raw.rawCaption);

  const category: Category = aiExtracted && raw.category ? raw.category : fallbackCategory;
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
      : buildFallbackTitle(raw.rawCaption, size, category, raw.messageId);

  const channel = raw.channel.toLowerCase();

  return {
    id: `${channel}-${raw.messageId}`,
    channel,
    messageId: raw.messageId,
    postUrl: raw.postUrl,
    rawCaption: raw.rawCaption,
    postedAt: toIsoDate(raw.postedAt),
    viewsRaw: raw.viewsRaw,
    images: Array.isArray(raw.images) ? raw.images : [],
    sourcePhotoCount: raw.sourcePhotoCount ?? raw.images?.length ?? 0,
    aiExtracted,
    title,
    category,
    size,
    brand: aiExtracted ? (raw.brand ?? null) : null,
    color: aiExtracted ? (raw.color ?? null) : null,
    condition: aiExtracted && raw.condition ? raw.condition : "thrift",
    priceETB,
    phone,
    location: aiExtracted ? (raw.location ?? null) : null,
    status,
    soldReports: typeof raw.soldReports === "number" ? raw.soldReports : 0,
  };
}

export function buildShopSummaries(
  items: CatalogItem[],
  shopMetaMap?: Map<string, { name?: string; bio?: string | null; claimed?: boolean }>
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
      const meta = shopMetaMap?.get(channel);

      return {
        channel,
        name: meta?.name?.trim() || `@${channel}`,
        bio: meta?.bio ?? null,
        claimed: meta?.claimed === true,
        totalCount: shopItems.length,
        availableCount,
        soldCount: shopItems.length - availableCount,
        minPriceETB: prices.length > 0 ? Math.min(...prices) : null,
        maxPriceETB: prices.length > 0 ? Math.max(...prices) : null,
        previewImage,
      };
    })
    .sort((a, b) => b.availableCount - a.availableCount || b.totalCount - a.totalCount);
}

export async function loadCatalog(filterChannel?: string): Promise<CatalogLoadResult> {
  const targetChannel = filterChannel?.trim().toLowerCase();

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
        claimed?: boolean;
        isActive?: boolean;
      }>("shops");

      const activeShops = await shopsCol
        .find({
          isActive: { $ne: false },
          ...(targetChannel ? { telegramHandle: targetChannel } : {}),
        })
        .toArray();

      const activeHandles = new Set(activeShops.map((s) => s.telegramHandle.toLowerCase()));
      const shopMetaMap = new Map(
        activeShops.map((s) => [
          s.telegramHandle.toLowerCase(),
          { name: s.name, bio: s.bio ?? null, claimed: s.claimed === true },
        ])
      );

      if (activeHandles.size === 0) {
        return { items: [], shops: [], dataSource: "mongodb" };
      }

      const productsCol = db.collection<RawIngestRecord>("products");
      const docs = await productsCol
        .find({
          channel: { $in: Array.from(activeHandles) },
          isProduct: { $ne: false },
        })
        .sort({ postedAt: -1, messageId: -1 })
        .limit(targetChannel ? 100 : 300)
        .toArray();

      const items = docs.map(normalizeRecord);
      return {
        items,
        shops: buildShopSummaries(items, shopMetaMap),
        dataSource: "mongodb",
      };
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

    return {
      items,
      shops: buildShopSummaries(items),
      dataSource: "json",
    };
  } catch {
    return { items: [], shops: [], dataSource: "json" };
  }
}
