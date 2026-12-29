import { MongoClient, type Collection, type Db, type ObjectId } from "mongodb";
import type { Category, Condition, ListingStatus } from "./normalize";

export type ShopHealthStatus = "healthy" | "degraded" | "cooldown";

export interface ShopDocument {
  _id?: ObjectId;
  slug: string;
  telegramHandle: string;
  name: string;
  bio: string | null;
  phone: string | null;
  location: string | null;
  syncMode: "preview" | "bot";
  lastMessageId: number | null;
  claimed: boolean;
  isActive: boolean;
  healthStatus?: ShopHealthStatus;
  consecutiveFailures?: number;
  lastError?: string | null;
  lastSuccessAt?: Date | null;
  backoffUntil?: Date | null;
  claimContact?: string | null;
  claimRequestedAt?: Date | null;
  removedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PriceHistoryPoint {
  priceETB: number;
  recordedAt: Date;
}

export interface ProductDocument {
  _id?: ObjectId;
  shopId: ObjectId;
  channel: string;
  telegramChannel: string;
  messageId: number;
  postUrl: string;
  title: string | null;
  rawCaption: string;
  contentHash?: string;
  extractionMethod?: "gemini" | "fast-path" | "scrape-only";
  category: Category;
  subCategory: string | null;
  size: string | null;
  brand: string | null;
  color: string | null;
  condition: Condition;
  priceETB: number | null;
  priceHistory?: PriceHistoryPoint[];
  currency: "ETB";
  phone: string | null;
  location: string | null;
  images: string[];
  sourcePhotoCount: number;
  status: ListingStatus;
  soldReports: number;
  archived?: boolean;
  archivedAt?: Date | null;
  postedAt: Date | null;
  viewsRaw: string | null;
  aiExtracted: boolean;
  isProduct: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface SyncJobDocument {
  _id?: ObjectId;
  mode: "sync" | "repoll-sold";
  startedAt: Date;
  finishedAt: Date;
  durationMs: number;
  channelsTargeted: number;
  channelsSkippedCooldown: number;
  channelsSkippedRedirect: number;
  cachedReused: number;
  fastPathParsed: number;
  geminiParsed: number;
  soldFlipped: number;
  priceUpdates: number;
  webpUploadedCount: number;
  webpTotalBytes: number;
  errors: Array<{ channel: string; messageId?: number; error: string }>;
}

export interface MongoStore {
  client: MongoClient;
  db: Db;
  shops: Collection<ShopDocument>;
  products: Collection<ProductDocument>;
  syncJobs: Collection<SyncJobDocument>;
  close: () => Promise<void>;
}

export async function initMongoStore(): Promise<MongoStore | null> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) return null;

  const dbName = process.env.MONGODB_DB?.trim() || "bondasync";
  const client = new MongoClient(uri);
  await client.connect();

  const db = client.db(dbName);
  const shops = db.collection<ShopDocument>("shops");
  const products = db.collection<ProductDocument>("products");
  const syncJobs = db.collection<SyncJobDocument>("sync_jobs");

  await Promise.all([
    shops.createIndex({ slug: 1 }, { unique: true }),
    shops.createIndex({ telegramHandle: 1 }, { unique: true }),
    shops.createIndex({ isActive: 1, backoffUntil: 1 }),
    products.createIndex({ channel: 1, messageId: 1 }, { unique: true }),
    products.createIndex({ shopId: 1, postedAt: -1 }),
    products.createIndex({ status: 1, postedAt: -1 }),
    products.createIndex({ priceETB: 1 }),
    products.createIndex({ size: 1 }),
    products.createIndex({ category: 1, postedAt: -1 }),
    products.createIndex({ location: 1 }),
    products.createIndex({ archived: 1, status: 1, updatedAt: -1 }),
    products.createIndex(
      {
        title: "text",
        brand: "text",
        color: "text",
        location: "text",
        rawCaption: "text",
      },
      { name: "products_search_text" }
    ),
    syncJobs.createIndex({ startedAt: -1 }),
    db.collection("shop_stats_daily").createIndex({ channel: 1, date: 1 }, { unique: true }),
    db.collection("product_stats").createIndex({ channel: 1, messageId: 1 }, { unique: true }),
  ]);

  return {
    client,
    db,
    shops,
    products,
    syncJobs,
    close: () => client.close(),
  };
}

export async function upsertShop(
  store: MongoStore,
  input: {
    channel: string;
    name: string;
    bio: string | null;
    lastMessageId: number | null;
  }
): Promise<ShopDocument & { _id: ObjectId }> {
  const now = new Date();
  const handle = input.channel.toLowerCase();

  const result = await store.shops.findOneAndUpdate(
    { telegramHandle: handle },
    {
      $set: {
        name: input.name || `@${handle}`,
        bio: input.bio,
        healthStatus: "healthy",
        consecutiveFailures: 0,
        lastError: null,
        lastSuccessAt: now,
        backoffUntil: null,
        updatedAt: now,
        ...(input.lastMessageId !== null ? { lastMessageId: input.lastMessageId } : {}),
      },
      $setOnInsert: {
        slug: handle,
        telegramHandle: handle,
        phone: null,
        location: null,
        syncMode: "preview",
        claimed: false,
        isActive: true,
        createdAt: now,
      },
    },
    { upsert: true, returnDocument: "after" }
  );

  if (!result?._id) {
    throw new Error(`Failed to upsert shop @${handle}`);
  }

  return result as ShopDocument & { _id: ObjectId };
}

export async function recordShopFailure(
  store: MongoStore,
  channel: string,
  reason: string
): Promise<{ consecutiveFailures: number; backoffUntil: Date }> {
  const handle = channel.toLowerCase();
  const existing = await store.shops.findOne(
    { telegramHandle: handle },
    { projection: { consecutiveFailures: 1 } }
  );
  const nextFailures = (existing?.consecutiveFailures ?? 0) + 1;

  // Exponential backoff schedule: 15m -> 1h -> 6h -> 24h cap
  const backoffMinutes =
    nextFailures === 1
      ? 15
      : nextFailures === 2
        ? 60
        : nextFailures === 3
          ? 360
          : 1440;

  const now = new Date();
  const backoffUntil = new Date(now.getTime() + backoffMinutes * 60 * 1000);
  const healthStatus: ShopHealthStatus =
    nextFailures >= 3 ? "cooldown" : "degraded";

  await store.shops.updateOne(
    { telegramHandle: handle },
    {
      $set: {
        healthStatus,
        consecutiveFailures: nextFailures,
        lastError: reason.slice(0, 240),
        backoffUntil,
        updatedAt: now,
      },
      $setOnInsert: {
        slug: handle,
        telegramHandle: handle,
        name: `@${handle}`,
        bio: null,
        phone: null,
        location: null,
        syncMode: "preview",
        lastMessageId: null,
        claimed: false,
        isActive: true,
        createdAt: now,
      },
    },
    { upsert: true }
  );

  return { consecutiveFailures: nextFailures, backoffUntil };
}

export async function getCoolingDownShopHandles(
  store: MongoStore
): Promise<Set<string>> {
  const now = new Date();
  const docs = await store.shops
    .find(
      { backoffUntil: { $gt: now } },
      { projection: { telegramHandle: 1 } }
    )
    .toArray();
  return new Set(docs.map((d) => d.telegramHandle.toLowerCase()));
}

export async function recordSyncJob(
  store: MongoStore,
  job: Omit<SyncJobDocument, "_id">
): Promise<void> {
  await store.syncJobs.insertOne(job);
}

export async function getExistingProductsMap(
  store: MongoStore,
  channel: string
): Promise<Map<number, ProductDocument>> {
  const docs = await store.products
    .find({ channel: channel.toLowerCase() })
    .toArray();
  return new Map(docs.map((doc) => [doc.messageId, doc]));
}

export async function upsertProduct(
  store: MongoStore,
  doc: Omit<ProductDocument, "_id" | "createdAt" | "updatedAt" | "soldReports">
): Promise<void> {
  const now = new Date();
  const initialPriceHistory: PriceHistoryPoint[] =
    typeof doc.priceETB === "number"
      ? [{ priceETB: doc.priceETB, recordedAt: now }]
      : [];

  const { priceHistory: _ignored, ...rest } = doc;
  await store.products.updateOne(
    { channel: doc.channel, messageId: doc.messageId },
    {
      $set: {
        ...rest,
        updatedAt: now,
      },
      $setOnInsert: {
        soldReports: 0,
        priceHistory: initialPriceHistory,
        createdAt: now,
      },
    },
    { upsert: true }
  );
}

export async function markProductStatusAndMeta(
  store: MongoStore,
  channel: string,
  messageId: number,
  updates: {
    status?: ListingStatus;
    rawCaption?: string;
    viewsRaw?: string | null;
    contentHash?: string;
    priceETB?: number | null;
  },
  appendPricePoint?: number | null
): Promise<boolean> {
  const now = new Date();
  const updateOp: Record<string, unknown> = {
    $set: {
      ...updates,
      updatedAt: now,
    },
  };
  if (typeof appendPricePoint === "number") {
    updateOp.$push = {
      priceHistory: { priceETB: appendPricePoint, recordedAt: now },
    };
  }

  const result = await store.products.updateOne(
    { channel: channel.toLowerCase(), messageId },
    updateOp
  );
  return result.modifiedCount > 0;
}

export async function getInactiveShopHandles(store: MongoStore): Promise<Set<string>> {
  const docs = await store.shops
    .find({ isActive: false }, { projection: { telegramHandle: 1 } })
    .toArray();
  return new Set(docs.map((d) => d.telegramHandle.toLowerCase()));
}

export async function getActiveShopHandles(store: MongoStore): Promise<string[]> {
  const docs = await store.shops
    .find({ isActive: { $ne: false } }, { projection: { telegramHandle: 1 } })
    .toArray();
  return docs.map((d) => d.telegramHandle.toLowerCase());
}

export async function archiveStaleSoldProducts(
  store: MongoStore,
  olderThanDays = 90
): Promise<number> {
  const cutoff = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000);
  const now = new Date();
  const res = await store.products.updateMany(
    {
      status: "sold",
      archived: { $ne: true },
      $or: [
        { postedAt: { $lt: cutoff } },
        { postedAt: null, updatedAt: { $lt: cutoff } },
      ],
    },
    {
      $set: {
        archived: true,
        archivedAt: now,
        updatedAt: now,
      },
    }
  );
  return res.modifiedCount;
}
