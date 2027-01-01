import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { listAdminAuditLogs } from "@/lib/admin-audit";
import { getMongoDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

function getStartDate30d(): string {
  const addisMs = Date.now() - 29 * 24 * 60 * 60 * 1000 + 3 * 60 * 60 * 1000;
  return new Date(addisMs).toISOString().slice(0, 10);
}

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

    const start30 = getStartDate30d();

    const [boostDocs, featuredShops, leadValueRows, auditLogs] =
      await Promise.all([
        db
          .collection<{
            boostId: string;
            channel: string;
            plan?: string;
            planLabel?: string;
            amountETB?: number;
            durationDays?: number;
            paymentMethod?: string;
            receiptRef?: string;
            note?: string | null;
            status?: string;
            createdAt?: Date | string | null;
            reviewedAt?: Date | string | null;
          }>("boost_requests")
          .find({})
          .sort({ createdAt: -1 })
          .limit(40)
          .toArray(),
        db
          .collection<{
            telegramHandle: string;
            name?: string;
            claimed?: boolean;
            featuredUntil?: Date | string | null;
          }>("shops")
          .find({ featured: true })
          .limit(50)
          .toArray(),
        db
          .collection("shop_stats_daily")
          .aggregate<{
            _id: string;
            views30d: number;
            clicks30d: number;
          }>([
            { $match: { date: { $gte: start30 } } },
            {
              $group: {
                _id: "$channel",
                views30d: {
                  $sum: {
                    $add: [
                      { $ifNull: ["$shopViews", 0] },
                      { $ifNull: ["$productViews", 0] },
                    ],
                  },
                },
                clicks30d: { $sum: { $ifNull: ["$telegramClicks", 0] } },
              },
            },
            { $sort: { clicks30d: -1, views30d: -1 } },
            { $limit: 20 },
          ])
          .toArray(),
        listAdminAuditLogs(60),
      ]);

    const featuredSet = new Set(
      featuredShops.map((s) => s.telegramHandle.toLowerCase())
    );
    const shopMetaDocs =
      leadValueRows.length > 0
        ? await db
            .collection<{
              telegramHandle: string;
              claimed?: boolean;
              featured?: boolean;
            }>("shops")
            .find({
              telegramHandle: { $in: leadValueRows.map((r) => r._id) },
            })
            .toArray()
        : [];
    const shopMetaMap = new Map(
      shopMetaDocs.map((s) => [s.telegramHandle.toLowerCase(), s])
    );

    const boosts = boostDocs.map((b) => ({
      boostId: b.boostId,
      channel: b.channel,
      planLabel: b.planLabel ?? b.plan ?? "Boost",
      amountETB: b.amountETB ?? 0,
      durationDays: b.durationDays ?? 7,
      paymentMethod: b.paymentMethod ?? "manual",
      receiptRef: b.receiptRef ?? "—",
      note: b.note ?? null,
      status: b.status ?? "pending",
      createdAt: b.createdAt ? new Date(b.createdAt).toISOString() : null,
      reviewedAt: b.reviewedAt ? new Date(b.reviewedAt).toISOString() : null,
    }));

    const approvedRevenueETB = boosts
      .filter((b) => b.status === "approved")
      .reduce((sum, b) => sum + b.amountETB, 0);

    const merchantLeadValue = leadValueRows.map((r) => {
      const handle = r._id.toLowerCase();
      const meta = shopMetaMap.get(handle);
      return {
        channel: handle,
        views30d: r.views30d,
        clicks30d: r.clicks30d,
        ctrPercent:
          r.views30d > 0
            ? Math.round((r.clicks30d / r.views30d) * 1000) / 10
            : 0,
        claimed: meta?.claimed === true,
        featured: meta?.featured === true || featuredSet.has(handle),
      };
    });

    return NextResponse.json({
      ok: true,
      summary: {
        pendingBoosts: boosts.filter((b) => b.status === "pending").length,
        activeFeaturedShops: featuredShops.length,
        approvedRevenueETB,
        auditEntries: auditLogs.length,
      },
      boosts,
      featuredShops: featuredShops.map((s) => ({
        channel: s.telegramHandle.toLowerCase(),
        name: s.name || `@${s.telegramHandle}`,
        claimed: s.claimed === true,
        featuredUntil: s.featuredUntil
          ? new Date(s.featuredUntil).toISOString()
          : null,
      })),
      merchantLeadValue,
      auditLogs,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load revenue & audit";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
