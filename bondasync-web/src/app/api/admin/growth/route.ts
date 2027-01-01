import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { selectDailyDigestDeals } from "@/lib/channel-broadcast";
import { loadCatalog } from "@/lib/listings";
import { getMongoDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [{ items }, db] = await Promise.all([
      loadCatalog(),
      getMongoDb().catch(() => null),
    ]);

    const viralCandidates = selectDailyDigestDeals(items, 8).map((item) => ({
      channel: item.channel,
      messageId: item.messageId,
      title: item.title,
      priceETB: item.priceETB,
      location: item.location,
      image: item.images[0] ?? null,
      priceDropPercent: item.priceDropPercent ?? null,
      dealPercentBelowMedian: item.dealPercentBelowMedian ?? null,
      storyPosterUrl: `/api/og/deal/${encodeURIComponent(item.channel)}/${item.messageId}?format=story`,
      squarePosterUrl: `/api/og/deal/${encodeURIComponent(item.channel)}/${item.messageId}?format=square`,
      productUrl: `/p/${encodeURIComponent(item.channel)}/${item.messageId}`,
    }));

    let alertLeaderboard: Array<{
      keyword: string;
      watchers: number;
      avgMaxPriceETB: number | null;
    }> = [];

    if (db) {
      const rows = await db
        .collection("user_alerts")
        .aggregate<{
          _id: string;
          watchers: number;
          avgMaxPrice: number | null;
        }>([
          {
            $group: {
              _id: { $toLower: "$keyword" },
              watchers: { $sum: 1 },
              avgMaxPrice: { $avg: "$maxPriceETB" },
            },
          },
          { $sort: { watchers: -1 } },
          { $limit: 20 },
        ])
        .toArray();

      alertLeaderboard = rows
        .filter((r) => typeof r._id === "string" && r._id.trim().length > 0)
        .map((r) => ({
          keyword: r._id,
          watchers: r.watchers,
          avgMaxPriceETB:
            typeof r.avgMaxPrice === "number" && Number.isFinite(r.avgMaxPrice)
              ? Math.round(r.avgMaxPrice)
              : null,
        }));
    }

    return NextResponse.json({
      ok: true,
      viralCandidates,
      alertLeaderboard,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load growth studio";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
