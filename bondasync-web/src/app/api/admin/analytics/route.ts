import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { inferItemCity } from "@/lib/cities";
import { loadCatalog } from "@/lib/listings";
import { getMongoDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

function getRecentAddisDateKeys(days: number): string[] {
  const keys: string[] = [];
  const now = Date.now();
  for (let i = days - 1; i >= 0; i--) {
    const addisMs = now - i * 24 * 60 * 60 * 1000 + 3 * 60 * 60 * 1000;
    keys.push(new Date(addisMs).toISOString().slice(0, 10));
  }
  return keys;
}

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [{ items, shops }, db] = await Promise.all([
    loadCatalog(),
    getMongoDb().catch(() => null),
  ]);

  const dateKeys30 = getRecentAddisDateKeys(30);
  const dateKeys14 = dateKeys30.slice(-14);
  const start30 = dateKeys30[0];

  // 1. Supply & AI Intelligence from live catalog
  const cityCounts = new Map<string, number>();
  const categoryCounts = new Map<string, number>();
  let pricedCount = 0;
  let aiEnrichedCount = 0;
  let vectorEmbeddedCount = 0;

  for (const item of items) {
    const city = inferItemCity(item) ?? "Unspecified";
    cityCounts.set(city, (cityCounts.get(city) ?? 0) + 1);
    categoryCounts.set(item.category, (categoryCounts.get(item.category) ?? 0) + 1);
    if (item.priceETB !== null) pricedCount += 1;
    if (item.aiExtracted) aiEnrichedCount += 1;
    if (Array.isArray(item.embedding) && item.embedding.length > 0) {
      vectorEmbeddedCount += 1;
    }
  }

  const supplyByCity = Array.from(cityCounts.entries())
    .map(([city, count]) => ({ city, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  const supplyByCategory = Array.from(categoryCounts.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  // 2. Traffic, Top Shops, Visitor Geo & Growth KPIs from MongoDB
  const dailyMap = new Map<
    string,
    { date: string; shopViews: number; productViews: number; telegramClicks: number }
  >();
  for (const d of dateKeys14) {
    dailyMap.set(d, { date: d, shopViews: 0, productViews: 0, telegramClicks: 0 });
  }

  let totalShopViews30 = 0;
  let totalProductViews30 = 0;
  let totalClicks30 = 0;
  let topShops: Array<{
    channel: string;
    shopViews: number;
    productViews: number;
    telegramClicks: number;
  }> = [];
  let visitorGeo: Array<{ country: string; city: string; events: number }> = [];
  let topSearches: Array<{ query: string; searches: number; zeroResults: number }> = [];
  let zeroResultSearches: Array<{ query: string; searches: number; zeroResults: number }> = [];
  let utmCampaigns: Array<{
    source: string;
    medium: string;
    campaign: string;
    views: number;
    clicks: number;
  }> = [];
  let growth = {
    pushSubscribers: 0,
    telegramAlerts: 0,
    totalOffers: 0,
    openReports: 0,
  };

  if (db) {
    const [
      dailyRows,
      topShopRows,
      geoRows,
      pushCount,
      alertCount,
      offerCount,
      reportCount,
      topSearchRows,
      zeroSearchRows,
      utmRows,
    ] = await Promise.all([
      db
        .collection<{
          date: string;
          shopViews?: number;
          productViews?: number;
          telegramClicks?: number;
        }>("shop_stats_daily")
        .find({ date: { $gte: start30 } })
        .toArray(),
      db
        .collection("shop_stats_daily")
        .aggregate<{
          _id: string;
          shopViews: number;
          productViews: number;
          telegramClicks: number;
        }>([
          { $match: { date: { $gte: start30 } } },
          {
            $group: {
              _id: "$channel",
              shopViews: { $sum: { $ifNull: ["$shopViews", 0] } },
              productViews: { $sum: { $ifNull: ["$productViews", 0] } },
              telegramClicks: { $sum: { $ifNull: ["$telegramClicks", 0] } },
            },
          },
          { $sort: { telegramClicks: -1, productViews: -1 } },
          { $limit: 10 },
        ])
        .toArray(),
      db
        .collection("visitor_geo_daily")
        .aggregate<{
          _id: { country: string; city: string };
          events: number;
        }>([
          { $match: { date: { $gte: start30 } } },
          {
            $group: {
              _id: { country: "$country", city: "$city" },
              events: { $sum: { $ifNull: ["$events", 0] } },
            },
          },
          { $sort: { events: -1 } },
          { $limit: 12 },
        ])
        .toArray(),
      db.collection("push_subscriptions").countDocuments({ active: true }),
      db.collection("user_alerts").countDocuments({}),
      db.collection("offers").countDocuments({}),
      db.collection("scam_reports").countDocuments({ status: { $ne: "dismissed" } }),
      db
        .collection("search_demand_daily")
        .aggregate<{ _id: string; searches: number; zeroResults: number }>([
          { $match: { date: { $gte: start30 } } },
          {
            $group: {
              _id: "$query",
              searches: { $sum: { $ifNull: ["$searches", 0] } },
              zeroResults: { $sum: { $ifNull: ["$zeroResults", 0] } },
            },
          },
          { $sort: { searches: -1 } },
          { $limit: 20 },
        ])
        .toArray(),
      db
        .collection("search_demand_daily")
        .aggregate<{ _id: string; searches: number; zeroResults: number }>([
          { $match: { date: { $gte: start30 }, zeroResults: { $gt: 0 } } },
          {
            $group: {
              _id: "$query",
              searches: { $sum: { $ifNull: ["$searches", 0] } },
              zeroResults: { $sum: { $ifNull: ["$zeroResults", 0] } },
            },
          },
          { $sort: { zeroResults: -1, searches: -1 } },
          { $limit: 20 },
        ])
        .toArray(),
      db
        .collection("utm_attribution_daily")
        .aggregate<{
          _id: { source: string; medium: string; campaign: string };
          views: number;
          clicks: number;
        }>([
          { $match: { date: { $gte: start30 } } },
          {
            $group: {
              _id: {
                source: "$source",
                medium: "$medium",
                campaign: "$campaign",
              },
              views: { $sum: { $ifNull: ["$views", 0] } },
              clicks: { $sum: { $ifNull: ["$clicks", 0] } },
            },
          },
          { $sort: { clicks: -1, views: -1 } },
          { $limit: 15 },
        ])
        .toArray(),
    ]);

    for (const row of dailyRows) {
      const sv = row.shopViews ?? 0;
      const pv = row.productViews ?? 0;
      const tc = row.telegramClicks ?? 0;
      totalShopViews30 += sv;
      totalProductViews30 += pv;
      totalClicks30 += tc;
      const bucket = dailyMap.get(row.date);
      if (bucket) {
        bucket.shopViews += sv;
        bucket.productViews += pv;
        bucket.telegramClicks += tc;
      }
    }

    topShops = topShopRows.map((r) => ({
      channel: r._id,
      shopViews: r.shopViews,
      productViews: r.productViews,
      telegramClicks: r.telegramClicks,
    }));

    visitorGeo = geoRows.map((r) => ({
      country: r._id.country || "ET",
      city: r._id.city || "Unknown",
      events: r.events,
    }));

    growth = {
      pushSubscribers: pushCount,
      telegramAlerts: alertCount,
      totalOffers: offerCount,
      openReports: reportCount,
    };

    topSearches = topSearchRows.map((r) => ({
      query: r._id,
      searches: r.searches,
      zeroResults: r.zeroResults,
    }));

    zeroResultSearches = zeroSearchRows.map((r) => ({
      query: r._id,
      searches: r.searches,
      zeroResults: r.zeroResults,
    }));

    utmCampaigns = utmRows.map((r) => ({
      source: r._id.source || "direct",
      medium: r._id.medium || "referral",
      campaign: r._id.campaign || "none",
      views: r.views,
      clicks: r.clicks,
    }));
  }

  const totalViews30 = totalShopViews30 + totalProductViews30;
  const ctrPercent =
    totalViews30 > 0 ? Math.round((totalClicks30 / totalViews30) * 1000) / 10 : 0;

  return NextResponse.json({
    ok: true,
    traffic30d: {
      shopViews: totalShopViews30,
      productViews: totalProductViews30,
      telegramClicks: totalClicks30,
      ctrPercent,
    },
    dailySeries: Array.from(dailyMap.values()),
    topShops,
    visitorGeo,
    topSearches,
    zeroResultSearches,
    utmCampaigns,
    growth,
    catalog: {
      totalShops: shops.length,
      totalProducts: items.length,
      pricedCount,
      aiEnrichedCount,
      vectorEmbeddedCount,
      supplyByCity,
      supplyByCategory,
    },
  });
}
