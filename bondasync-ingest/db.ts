import { MongoClient, type Collection, type Db, type ObjectId } from "mongodb";
import type { Category, Condition, ListingStatus, PostType } from "./normalize";

export type ShopHealthStatus = "healthy" | "degraded" | "cooldown";
export type SyncTier = "hot" | "warm" | "cold";

export interface ShopDocument {
  _id?: ObjectId;
  slug: string;
  telegramHandle: string;
  name: string;
  bio: string | null;
  phone: string | null;
  location: string | null;
  syncMode: "preview" | "bot";
  syncTier?: SyncTier;
  lastPostAt?: Date | null;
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
  postType?: PostType;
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
  organization?: string | null;
  deadline?: string | null;
  employmentType?: string | null;
  applyUrl?: string | null;
  images: string[];
  imageHash?: string | null;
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
  const client = new MongoClient(uri, {
    compressors: ["zlib"],
    maxPoolSize: 10,
  });
  await client.connect();

  const db = client.db(dbName);
  const shops = db.collection<ShopDocument>("shops");
  const products = db.collection<ProductDocument>("products");
  const syncJobs = db.collection<SyncJobDocument>("sync_jobs");

  await Promise.all([
    shops.createIndex({ slug: 1 }, { unique: true }),
    shops.createIndex({ telegramHandle: 1 }, { unique: true }),
    shops.createIndex({ isActive: 1, backoffUntil: 1 }),
    shops.createIndex({ isActive: 1, syncTier: 1 }),
    products.createIndex({ channel: 1, messageId: 1 }, { unique: true }),
    products.createIndex({ archived: 1, isProduct: 1, postedAt: -1, messageId: -1 }),
    products.createIndex({ channel: 1, archived: 1, isProduct: 1, postedAt: -1, messageId: -1 }),
    products.createIndex({ category: 1, archived: 1, isProduct: 1, postedAt: -1, messageId: -1 }),
    products.createIndex({ category: 1, status: 1, priceETB: 1 }),
    products.createIndex({ shopId: 1, postedAt: -1 }),
    products.createIndex({ status: 1, postedAt: -1 }),
    products.createIndex({ priceETB: 1 }),
    products.createIndex({ size: 1 }),
    products.createIndex({ category: 1, postedAt: -1 }),
    products.createIndex({ postType: 1, archived: 1, postedAt: -1 }),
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
    db.collection("buyer_alerts").createIndex({ active: 1, keywordLower: 1 }),
    db.collection("alert_deliveries").createIndex(
      { chatId: 1, channel: 1, messageId: 1 },
      { unique: true }
    ),
    db.collection("discovered_channels").createIndex({ channel: 1 }, { unique: true }),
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
    syncTier?: SyncTier;
    lastPostAt?: Date | null;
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
        ...(input.syncTier ? { syncTier: input.syncTier } : {}),
        ...(input.lastPostAt ? { lastPostAt: input.lastPostAt } : {}),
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

export async function getActiveShopHandles(
  store: MongoStore,
  tierFilter?: SyncTier | "all"
): Promise<string[]> {
  const query: Record<string, unknown> = { isActive: { $ne: false } };
  if (tierFilter && tierFilter !== "all") {
    if (tierFilter === "hot") {
      // Include newly added shops without a syncTier yet so they get synced immediately
      query.$or = [{ syncTier: "hot" }, { syncTier: { $exists: false } }, { syncTier: null }];
    } else {
      query.syncTier = tierFilter;
    }
  }
  const docs = await store.shops
    .find(query, { projection: { telegramHandle: 1 } })
    .toArray();
  return docs.map((d) => d.telegramHandle.toLowerCase());
}

/**
 * Safely auto-promotes a newly verified high-trust Ethiopian channel into `shops`.
 * Uses `$setOnInsert` ONLY so it NEVER overrides or re-activates a shop an admin intentionally disabled.
 */
export async function promoteDiscoveredShop(
  store: MongoStore,
  input: {
    channel: string;
    name: string;
    bio: string | null;
  }
): Promise<boolean> {
  const handle = input.channel.trim().toLowerCase();
  if (!handle) return false;
  const now = new Date();
  const res = await store.shops.updateOne(
    { telegramHandle: handle },
    {
      $setOnInsert: {
        slug: handle,
        telegramHandle: handle,
        name: input.name || `@${handle}`,
        bio: input.bio,
        phone: null,
        location: null,
        syncMode: "preview",
        // Starts as "hot" so the very next 15-min sync pulls its listings,
        // after which index.ts automatically adjusts its real hot/warm/cold velocity tier.
        syncTier: "hot",
        lastMessageId: null,
        claimed: false,
        isActive: true,
        healthStatus: "healthy",
        consecutiveFailures: 0,
        lastError: null,
        createdAt: now,
        updatedAt: now,
      },
    },
    { upsert: true }
  );
  return res.upsertedCount > 0;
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

export async function dispatchBuyerAlertsForNewProduct(
  store: MongoStore,
  product: {
    channel: string;
    messageId: number;
    title: string | null;
    rawCaption: string;
    priceETB: number | null;
    status: ListingStatus;
    postUrl: string;
  }
): Promise<number> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token || !token.includes(":") || product.status !== "available") {
    return 0;
  }

  const haystack = `${product.title ?? ""} ${product.rawCaption}`.toLowerCase();
  const alertsCol = store.db.collection<{
    chatId: number;
    keyword: string;
    keywordLower: string;
    maxPriceETB: number | null;
    active: boolean;
  }>("buyer_alerts");

  const activeAlerts = await alertsCol.find({ active: true }).limit(500).toArray();
  if (activeAlerts.length === 0) return 0;

  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    "https://hulutera.com"
  ).replace(/\/+$/, "");

  const deliveriesCol = store.db.collection("alert_deliveries");
  let sent = 0;

  for (const alert of activeAlerts) {
    if (!haystack.includes(alert.keywordLower)) continue;
    if (
      typeof alert.maxPriceETB === "number" &&
      (product.priceETB === null || product.priceETB > alert.maxPriceETB)
    ) {
      continue;
    }

    const alreadySent = await deliveriesCol.findOne({
      chatId: alert.chatId,
      channel: product.channel,
      messageId: product.messageId,
    });
    if (alreadySent) continue;

    const priceText =
      typeof product.priceETB === "number"
        ? `${product.priceETB.toLocaleString("en-US")} ETB`
        : "Price on request";
    const webUrl = `${siteUrl}/p/${encodeURIComponent(product.channel)}/${product.messageId}`;

    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: alert.chatId,
          text: [
            `🔔 Alert match for "${alert.keyword}"!`,
            `🛍️ ${product.title ?? "New listing"}`,
            `💰 ${priceText} · @${product.channel}`,
            `🔗 ${webUrl}`,
          ].join("\n"),
        }),
      });
      if (res.ok) {
        await deliveriesCol.insertOne({
          chatId: alert.chatId,
          channel: product.channel,
          messageId: product.messageId,
          keyword: alert.keyword,
          sentAt: new Date(),
        });
        sent += 1;
      }
    } catch {
      // Never let a notification failure interrupt ingestion
    }
  }

  return sent;
}
