import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getGlobalAnalyticsSummary } from "@/lib/analytics";
import { getMongoDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = await getMongoDb();
    if (!db) {
      return NextResponse.json(
        { error: "MongoDB is not configured." },
        { status: 503 }
      );
    }

    const nowMs = Date.now();
    const since24h = new Date(nowMs - 24 * 60 * 60 * 1000);
    const addisDateKeys7: string[] = [];
    for (let i = 6; i >= 0; i -= 1) {
      const addisMs = nowMs - i * 24 * 60 * 60 * 1000 + 3 * 60 * 60 * 1000;
      addisDateKeys7.push(new Date(addisMs).toISOString().slice(0, 10));
    }
    const todayAddis = addisDateKeys7[addisDateKeys7.length - 1]!;
    const start7dAddis = addisDateKeys7[0]!;

    const [
      shopDocs,
      productCounts,
      syncJobs,
      discoveredDocs,
      boostDocs,
      flaggedDocs,
      analytics7d,
      newListings24h,
      daily7dRows,
    ] = await Promise.all([
      db
        .collection<{
          telegramHandle: string;
          name?: string;
          isActive?: boolean;
          claimed?: boolean;
          featured?: boolean;
          botConnected?: boolean;
          syncMode?: string;
          claimContact?: string | null;
          claimRequestedAt?: Date | string | null;
          healthStatus?: string;
          consecutiveFailures?: number;
          backoffUntil?: Date | string | null;
          lastError?: string | null;
          lastSyncedAt?: Date | string | null;
        }>("shops")
        .find({})
        .sort({ featured: -1, lastSyncedAt: -1 })
        .limit(300)
        .toArray(),
      db
        .collection("products")
        .aggregate<{ _id: string; total: number; available: number }>([
          { $match: { isProduct: { $ne: false } } },
          {
            $group: {
              _id: "$channel",
              total: { $sum: 1 },
              available: {
                $sum: { $cond: [{ $eq: ["$status", "available"] }, 1, 0] },
              },
            },
          },
        ])
        .toArray(),
      db
        .collection("sync_jobs")
        .find({})
        .sort({ startedAt: -1 })
        .limit(10)
        .toArray(),
      db
        .collection<{
          channel: string;
          name?: string;
          subscribersRaw?: string | null;
          commerceScore?: number;
          commercePosts?: number;
          totalPosts?: number;
        }>("discovered_channels")
        .find({})
        .sort({ commerceScore: -1 })
        .limit(20)
        .toArray(),
      db
        .collection<{
          boostId: string;
          channel: string;
          plan: string;
          planLabel?: string;
          amountETB: number;
          durationDays?: number;
          paymentMethod: string;
          receiptRef: string;
          note?: string | null;
          status: string;
          createdAt?: Date | string | null;
        }>("boost_requests")
        .find({ status: "pending" })
        .sort({ createdAt: -1 })
        .limit(20)
        .toArray(),
      db
        .collection<{
          channel: string;
          messageId: number;
          title?: string | null;
          priceETB?: number | null;
          scamReports?: number;
          underReview?: boolean;
          lastScamReportAt?: Date | string | null;
        }>("products")
        .find({
          archived: { $ne: true },
          $or: [{ scamReports: { $gte: 1 } }, { underReview: true }],
        })
        .sort({ scamReports: -1, lastScamReportAt: -1 })
        .limit(20)
        .toArray(),
      getGlobalAnalyticsSummary(7),
      db.collection("products").countDocuments({
        isProduct: { $ne: false },
        archived: { $ne: true },
        createdAt: { $gte: since24h },
      }),
      db
        .collection("shop_stats_daily")
        .aggregate<{
          _id: string;
          views: number;
          clicks: number;
        }>([
          { $match: { date: { $gte: start7dAddis } } },
          {
            $group: {
              _id: "$date",
              views: {
                $sum: {
                  $add: [
                    { $ifNull: ["$shopViews", 0] },
                    { $ifNull: ["$productViews", 0] },
                  ],
                },
              },
              clicks: { $sum: { $ifNull: ["$telegramClicks", 0] } },
            },
          },
        ])
        .toArray(),
    ]);

    const countMap = new Map(
      productCounts.map((c) => [c._id, { total: c.total, available: c.available }])
    );

    const shops = shopDocs.map((s) => {
      const counts = countMap.get(s.telegramHandle) ?? { total: 0, available: 0 };
      return {
        channel: s.telegramHandle,
        name: s.name || `@${s.telegramHandle}`,
        isActive: s.isActive !== false,
        claimed: s.claimed === true,
        featured: s.featured === true,
        botConnected: s.botConnected === true || s.syncMode === "bot",
        claimContact: s.claimContact ?? null,
        claimRequestedAt: s.claimRequestedAt
          ? new Date(s.claimRequestedAt).toISOString()
          : null,
        healthStatus: s.healthStatus ?? "healthy",
        consecutiveFailures: s.consecutiveFailures ?? 0,
        backoffUntil: s.backoffUntil
          ? new Date(s.backoffUntil).toISOString()
          : null,
        lastError: s.lastError ?? null,
        lastSyncedAt: s.lastSyncedAt
          ? new Date(s.lastSyncedAt).toISOString()
          : null,
        totalProducts: counts.total,
        availableProducts: counts.available,
      };
    });

    const pendingClaims = shops.filter(
      (s) => s.claimRequestedAt !== null && !s.claimed
    );

    const recentSyncJobs = syncJobs.map((j) => ({
      id: String(j._id),
      mode: String(j.mode ?? "sync"),
      startedAt: j.startedAt ? new Date(j.startedAt as string | Date).toISOString() : null,
      durationMs: Number(j.durationMs ?? 0),
      channelsTargeted: Number(j.channelsTargeted ?? 0),
      channelsSkippedCooldown: Number(j.channelsSkippedCooldown ?? 0),
      fastPathParsed: Number(j.fastPathParsed ?? 0),
      geminiParsed: Number(j.geminiParsed ?? 0),
      cachedReused: Number(j.cachedReused ?? 0),
      soldFlipped: Number(j.soldFlipped ?? 0),
      webpUploadedCount: Number(j.webpUploadedCount ?? 0),
      errorCount: Array.isArray(j.errors) ? j.errors.length : 0,
    }));

    const existingHandles = new Set(shops.map((s) => s.channel));
    const discoveredChannels = discoveredDocs
      .filter((d) => !existingHandles.has(d.channel.toLowerCase()))
      .map((d) => ({
        channel: d.channel.toLowerCase(),
        name: d.name || `@${d.channel}`,
        subscribersRaw: d.subscribersRaw ?? null,
        commerceScore: d.commerceScore ?? 0,
        commercePosts: d.commercePosts ?? 0,
        totalPosts: d.totalPosts ?? 0,
      }));

    const pendingBoosts = boostDocs.map((b) => ({
      boostId: b.boostId,
      channel: b.channel,
      planLabel: b.planLabel ?? b.plan,
      amountETB: b.amountETB,
      durationDays: b.durationDays ?? 7,
      paymentMethod: b.paymentMethod,
      receiptRef: b.receiptRef,
      note: b.note ?? null,
      createdAt: b.createdAt ? new Date(b.createdAt).toISOString() : null,
    }));

    const flaggedListings = flaggedDocs.map((f) => ({
      channel: f.channel,
      messageId: f.messageId,
      title: f.title ?? `Listing #${f.messageId}`,
      priceETB: typeof f.priceETB === "number" ? f.priceETB : null,
      scamReports: f.scamReports ?? 1,
      underReview: f.underReview === true,
      lastScamReportAt: f.lastScamReportAt
        ? new Date(f.lastScamReportAt).toISOString()
        : null,
    }));

    const dailyMap = new Map(
      daily7dRows.map((d) => [d._id, { views: d.views, clicks: d.clicks }])
    );
    const todayStats = dailyMap.get(todayAddis) ?? { views: 0, clicks: 0 };
    const views24h = todayStats.views;
    const clicks24h = todayStats.clicks;
    const totalLiveListings = shops.reduce(
      (sum, s) => sum + s.availableProducts,
      0
    );
    const activeShopsCount = shops.filter((s) => s.isActive).length;
    const cooldownShopsCount = shops.filter(
      (s) => s.consecutiveFailures > 0 || s.healthStatus !== "healthy"
    ).length;

    const kpis = {
      totalLiveListings,
      activeShops: activeShopsCount,
      totalShops: shops.length,
      newListings24h,
      views24h,
      clicks24h,
      ctr24hPercent:
        views24h > 0 ? Math.round((clicks24h / views24h) * 1000) / 10 : 0,
      openScamReports: flaggedListings.length,
      pendingDiscoveries: discoveredChannels.length,
      cooldownShops: cooldownShopsCount,
    };

    const daily7d = addisDateKeys7.map((date) => ({
      date,
      views: dailyMap.get(date)?.views ?? 0,
      clicks: dailyMap.get(date)?.clicks ?? 0,
    }));

    return NextResponse.json({
      shops,
      pendingClaims,
      pendingBoosts,
      flaggedListings,
      recentSyncJobs,
      discoveredChannels,
      analytics7d,
      kpis,
      daily7d,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load admin overview";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
