import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { getMongoDb } from "./mongo";

export const ANALYTICS_EVENT_TYPES = [
  "shop_view",
  "product_view",
  "telegram_click",
] as const;

export type AnalyticsEventType = (typeof ANALYTICS_EVENT_TYPES)[number];

export interface AnalyticsEventInput {
  type: AnalyticsEventType;
  channel: string;
  messageId?: number | null;
  country?: string | null;
  city?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
}

export interface DailyShopStat {
  date: string; // YYYY-MM-DD in Africa/Addis_Ababa
  shopViews: number;
  productViews: number;
  telegramClicks: number;
}

export interface ProductStatSummary {
  channel: string;
  messageId: number;
  productViews: number;
  telegramClicks: number;
}

export interface ShopInsightsData {
  channel: string;
  last7Days: {
    shopViews: number;
    productViews: number;
    telegramClicks: number;
    ctrPercent: number;
  };
  last30Days: {
    shopViews: number;
    productViews: number;
    telegramClicks: number;
    ctrPercent: number;
  };
  dailySeries: DailyShopStat[];
  topProducts: ProductStatSummary[];
  storage: "mongodb" | "local";
}

interface LocalAnalyticsStore {
  daily: Record<
    string,
    { channel: string; date: string; shopViews: number; productViews: number; telegramClicks: number }
  >;
  products: Record<
    string,
    { channel: string; messageId: number; productViews: number; telegramClicks: number }
  >;
}

const LOCAL_ANALYTICS_PATH = path.resolve(
  process.cwd(),
  "data",
  "local-analytics.json"
);

function getAddisDateKey(date = new Date()): string {
  // Africa/Addis_Ababa is UTC+3 year-round
  const addisMs = date.getTime() + 3 * 60 * 60 * 1000;
  return new Date(addisMs).toISOString().slice(0, 10);
}

function getRecentDateKeys(days: number): string[] {
  const keys: string[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    keys.push(getAddisDateKey(d));
  }
  return keys;
}

function calcCtr(clicks: number, views: number): number {
  if (views <= 0) return 0;
  return Math.round((clicks / views) * 1000) / 10;
}

async function readLocalAnalytics(): Promise<LocalAnalyticsStore> {
  try {
    const raw = await readFile(LOCAL_ANALYTICS_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<LocalAnalyticsStore>;
    return {
      daily: parsed.daily ?? {},
      products: parsed.products ?? {},
    };
  } catch {
    return { daily: {}, products: {} };
  }
}

async function writeLocalAnalytics(store: LocalAnalyticsStore): Promise<void> {
  await mkdir(path.dirname(LOCAL_ANALYTICS_PATH), { recursive: true });
  await writeFile(LOCAL_ANALYTICS_PATH, JSON.stringify(store, null, 2), "utf-8");
}

export async function recordAnalyticsEvent(
  input: AnalyticsEventInput
): Promise<{ ok: true; storage: "mongodb" | "local" }> {
  const channel = input.channel.trim().toLowerCase();
  const messageId =
    typeof input.messageId === "number" && Number.isInteger(input.messageId) && input.messageId > 0
      ? input.messageId
      : null;
  const dateKey = getAddisDateKey();
  const now = new Date();

  const incField =
    input.type === "shop_view"
      ? "shopViews"
      : input.type === "product_view"
        ? "productViews"
        : "telegramClicks";

  const db = await getMongoDb();
  if (db) {
    const dailyCol = db.collection("shop_stats_daily");
    await dailyCol.updateOne(
      { channel, date: dateKey },
      {
        $inc: { [incField]: 1 },
        $set: { updatedAt: now },
        $setOnInsert: {
          channel,
          date: dateKey,
          createdAt: now,
        },
      },
      { upsert: true }
    );

    if (messageId !== null && (input.type === "product_view" || input.type === "telegram_click")) {
      const productStatsCol = db.collection("product_stats");
      await productStatsCol.updateOne(
        { channel, messageId },
        {
          $inc: { [incField]: 1 },
          $set: { updatedAt: now },
          $setOnInsert: {
            channel,
            messageId,
            createdAt: now,
          },
        },
        { upsert: true }
      );
    }

    const country = input.country?.trim().slice(0, 8).toUpperCase() || null;
    const city = input.city?.trim().slice(0, 64) || null;
    if (country || city) {
      await db
        .collection("visitor_geo_daily")
        .updateOne(
          { date: dateKey, country: country ?? "ET", city: city ?? "Unknown" },
          {
            $inc: { events: 1 },
            $set: { updatedAt: now },
            $setOnInsert: { createdAt: now },
          },
          { upsert: true }
        )
        .catch(() => undefined);
    }

    const utmSource = input.utmSource?.trim().toLowerCase().slice(0, 48) || null;
    const utmMedium = input.utmMedium?.trim().toLowerCase().slice(0, 48) || null;
    const utmCampaign = input.utmCampaign?.trim().toLowerCase().slice(0, 64) || null;
    if (utmSource) {
      const utmInc =
        input.type === "telegram_click" ? { clicks: 1 } : { views: 1 };
      await db
        .collection("utm_attribution_daily")
        .updateOne(
          {
            date: dateKey,
            source: utmSource,
            medium: utmMedium ?? "direct",
            campaign: utmCampaign ?? "none",
          },
          {
            $inc: utmInc,
            $set: { updatedAt: now },
            $setOnInsert: { createdAt: now },
          },
          { upsert: true }
        )
        .catch(() => undefined);
    }

    return { ok: true, storage: "mongodb" };
  }

  const local = await readLocalAnalytics();
  const dailyKey = `${channel}:${dateKey}`;
  const currentDaily = local.daily[dailyKey] ?? {
    channel,
    date: dateKey,
    shopViews: 0,
    productViews: 0,
    telegramClicks: 0,
  };
  currentDaily[incField] += 1;
  local.daily[dailyKey] = currentDaily;

  if (messageId !== null && (input.type === "product_view" || input.type === "telegram_click")) {
    const prodKey = `${channel}:${messageId}`;
    const currentProd = local.products[prodKey] ?? {
      channel,
      messageId,
      productViews: 0,
      telegramClicks: 0,
    };
    if (input.type === "product_view") currentProd.productViews += 1;
    if (input.type === "telegram_click") currentProd.telegramClicks += 1;
    local.products[prodKey] = currentProd;
  }

  await writeLocalAnalytics(local);
  return { ok: true, storage: "local" };
}

export async function getShopInsights(
  rawChannel: string,
  chartDays = 14
): Promise<ShopInsightsData> {
  const channel = rawChannel.trim().toLowerCase();
  const last30Keys = getRecentDateKeys(30);
  const last7Set = new Set(last30Keys.slice(-7));
  const chartKeys = last30Keys.slice(-chartDays);
  const startDate = last30Keys[0] ?? getAddisDateKey();

  const dailyMap = new Map<string, DailyShopStat>();
  let topProducts: ProductStatSummary[] = [];
  let storage: "mongodb" | "local" = "local";

  const db = await getMongoDb().catch(() => null);
  if (db) {
    storage = "mongodb";
    const [dailyDocs, productDocs] = await Promise.all([
      db
        .collection<{
          date: string;
          shopViews?: number;
          productViews?: number;
          telegramClicks?: number;
        }>("shop_stats_daily")
        .find({ channel, date: { $gte: startDate } })
        .toArray(),
      db
        .collection<{
          channel: string;
          messageId: number;
          productViews?: number;
          telegramClicks?: number;
        }>("product_stats")
        .find({ channel })
        .sort({ telegramClicks: -1, productViews: -1 })
        .limit(8)
        .toArray(),
    ]);

    for (const doc of dailyDocs) {
      dailyMap.set(doc.date, {
        date: doc.date,
        shopViews: doc.shopViews ?? 0,
        productViews: doc.productViews ?? 0,
        telegramClicks: doc.telegramClicks ?? 0,
      });
    }

    topProducts = productDocs.map((d) => ({
      channel: d.channel,
      messageId: d.messageId,
      productViews: d.productViews ?? 0,
      telegramClicks: d.telegramClicks ?? 0,
    }));
  } else {
    const local = await readLocalAnalytics();
    for (const row of Object.values(local.daily)) {
      if (row.channel === channel && row.date >= startDate) {
        dailyMap.set(row.date, {
          date: row.date,
          shopViews: row.shopViews,
          productViews: row.productViews,
          telegramClicks: row.telegramClicks,
        });
      }
    }
    topProducts = Object.values(local.products)
      .filter((p) => p.channel === channel)
      .sort(
        (a, b) =>
          b.telegramClicks - a.telegramClicks || b.productViews - a.productViews
      )
      .slice(0, 8);
  }

  let sv7 = 0;
  let pv7 = 0;
  let tc7 = 0;
  let sv30 = 0;
  let pv30 = 0;
  let tc30 = 0;

  for (const date of last30Keys) {
    const stat = dailyMap.get(date);
    if (!stat) continue;
    sv30 += stat.shopViews;
    pv30 += stat.productViews;
    tc30 += stat.telegramClicks;
    if (last7Set.has(date)) {
      sv7 += stat.shopViews;
      pv7 += stat.productViews;
      tc7 += stat.telegramClicks;
    }
  }

  const dailySeries: DailyShopStat[] = chartKeys.map((date) => {
    const stat = dailyMap.get(date);
    return (
      stat ?? {
        date,
        shopViews: 0,
        productViews: 0,
        telegramClicks: 0,
      }
    );
  });

  return {
    channel,
    last7Days: {
      shopViews: sv7,
      productViews: pv7,
      telegramClicks: tc7,
      ctrPercent: calcCtr(tc7, sv7 + pv7),
    },
    last30Days: {
      shopViews: sv30,
      productViews: pv30,
      telegramClicks: tc30,
      ctrPercent: calcCtr(tc30, sv30 + pv30),
    },
    dailySeries,
    topProducts,
    storage,
  };
}

export async function getGlobalAnalyticsSummary(days = 7): Promise<{
  shopViews: number;
  productViews: number;
  telegramClicks: number;
}> {
  const startDate = getRecentDateKeys(days)[0] ?? getAddisDateKey();
  const db = await getMongoDb().catch(() => null);

  if (db) {
    const docs = await db
      .collection<{
        shopViews?: number;
        productViews?: number;
        telegramClicks?: number;
      }>("shop_stats_daily")
      .find({ date: { $gte: startDate } })
      .toArray();

    return docs.reduce(
      (acc, d) => ({
        shopViews: acc.shopViews + (d.shopViews ?? 0),
        productViews: acc.productViews + (d.productViews ?? 0),
        telegramClicks: acc.telegramClicks + (d.telegramClicks ?? 0),
      }),
      { shopViews: 0, productViews: 0, telegramClicks: 0 }
    );
  }

  const local = await readLocalAnalytics();
  return Object.values(local.daily)
    .filter((d) => d.date >= startDate)
    .reduce(
      (acc, d) => ({
        shopViews: acc.shopViews + d.shopViews,
        productViews: acc.productViews + d.productViews,
        telegramClicks: acc.telegramClicks + d.telegramClicks,
      }),
      { shopViews: 0, productViews: 0, telegramClicks: 0 }
    );
}

/**
 * Mission 22: Aggregates normalized buyer search queries and zero-result gaps
 * per Addis Ababa day into `search_demand_daily` (fire-and-forget, zero user latency).
 */
export function normalizeSearchDemandQuery(raw: string): string | null {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (cleaned.length < 2 || cleaned.length > 64) return null;
  if (/^https?:\/\//i.test(cleaned)) return null;
  return cleaned;
}

interface SearchDemandBufferEntry {
  searches: number;
  zeroResults: number;
  lastResultCount: number;
  lastFlushAt: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __htSearchDemandBuffer: Map<string, SearchDemandBufferEntry> | undefined;
}

function getSearchDemandBuffer(): Map<string, SearchDemandBufferEntry> {
  if (!globalThis.__htSearchDemandBuffer) {
    globalThis.__htSearchDemandBuffer = new Map();
  }
  return globalThis.__htSearchDemandBuffer;
}

const SEARCH_DEMAND_FLUSH_INTERVAL_MS = 10_000;

export async function recordSearchDemand(input: {
  query: string;
  resultCount: number;
}): Promise<void> {
  const normalized = normalizeSearchDemandQuery(input.query);
  if (!normalized) return;

  const dateKey = getAddisDateKey();
  const key = `${dateKey}|${normalized}`;
  const nowMs = Date.now();
  const isZero = input.resultCount <= 0 ? 1 : 0;

  // Coalesce burst search spikes (e.g. 5,000 TikTok clicks searching "iphone")
  // into at most 1 MongoDB write per query every 10s so Atlas M0 never saturates.
  const buffer = getSearchDemandBuffer();
  const prev = buffer.get(key);
  if (prev && nowMs - prev.lastFlushAt < SEARCH_DEMAND_FLUSH_INTERVAL_MS) {
    prev.searches += 1;
    prev.zeroResults += isZero;
    prev.lastResultCount = input.resultCount;
    return;
  }

  const flushSearches = (prev?.searches ?? 0) + 1;
  const flushZero = (prev?.zeroResults ?? 0) + isZero;
  buffer.set(key, {
    searches: 0,
    zeroResults: 0,
    lastResultCount: input.resultCount,
    lastFlushAt: nowMs,
  });

  if (buffer.size > 400) {
    const oldest = buffer.keys().next().value;
    if (oldest) buffer.delete(oldest);
  }

  try {
    const db = await getMongoDb();
    if (!db) return;

    const now = new Date();
    await db.collection("search_demand_daily").updateOne(
      { date: dateKey, query: normalized },
      {
        $inc: { searches: flushSearches, zeroResults: flushZero },
        $set: { lastResultCount: input.resultCount, updatedAt: now },
        $setOnInsert: { date: dateKey, query: normalized, createdAt: now },
      },
      { upsert: true }
    );
  } catch {
    // Non-fatal telemetry
  }
}
