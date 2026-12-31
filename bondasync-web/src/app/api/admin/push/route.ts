import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { broadcastDailyDealsToChannel } from "@/lib/channel-broadcast";
import { normalizeCityParam } from "@/lib/cities";
import { getMongoDb } from "@/lib/mongo";
import { isPushConfigured, sendWebPushBroadcast } from "@/lib/push";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getMongoDb();
  let total = 0;
  let active = 0;
  let byCity: Array<{ city: string; count: number }> = [];
  let recentBroadcasts: Array<{
    id: string;
    mode: string;
    title: string;
    sent: number;
    failed: number;
    target: string | null;
    createdAt: string | null;
  }> = [];

  if (db) {
    const subsCol = db.collection("push_subscriptions");
    const [tCount, aCount, cityAgg, logs] = await Promise.all([
      subsCol.countDocuments({}),
      subsCol.countDocuments({ active: true }),
      subsCol
        .aggregate<{ _id: string | null; count: number }>([
          { $match: { active: true } },
          { $group: { _id: "$city", count: { $sum: 1 } } },
          { $sort: { count: -1 } },
          { $limit: 12 },
        ])
        .toArray(),
      db
        .collection("push_broadcasts")
        .find({})
        .sort({ createdAt: -1 })
        .limit(12)
        .toArray(),
    ]);

    total = tCount;
    active = aCount;
    byCity = cityAgg.map((row) => ({
      city: row._id || "All Ethiopia",
      count: row.count,
    }));
    recentBroadcasts = logs.map((doc) => ({
      id: String(doc._id),
      mode: String(doc.mode ?? "push"),
      title: String(doc.title ?? "Broadcast"),
      sent: Number(doc.sent ?? 0),
      failed: Number(doc.failed ?? 0),
      target: typeof doc.target === "string" ? doc.target : null,
      createdAt: doc.createdAt ? new Date(doc.createdAt as string | Date).toISOString() : null,
    }));
  }

  return NextResponse.json({
    ok: true,
    pushConfigured: isPushConfigured(),
    botConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim()),
    defaultDealsChannel: process.env.TELEGRAM_DEALS_CHANNEL_ID?.trim() || null,
    stats: { total, active, byCity },
    recentBroadcasts,
  });
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const mode = body.mode === "telegram_deals" ? "telegram_deals" : "push";
  const db = await getMongoDb();

  if (mode === "telegram_deals") {
    const channelId =
      typeof body.channelId === "string" ? body.channelId.trim() : null;
    const maxItems =
      typeof body.maxItems === "number" ? Math.trunc(body.maxItems) : 3;

    const result = await broadcastDailyDealsToChannel({
      channelId,
      maxItems,
    });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error ?? "Telegram broadcast failed." },
        { status: 400 }
      );
    }

    if (db) {
      await db.collection("push_broadcasts").insertOne({
        mode: "telegram_deals",
        title: `Daily Deals (${result.postedCount} items)`,
        sent: result.postedCount,
        failed: 0,
        target: result.targetChannel,
        createdAt: new Date(),
      });
    }

    return NextResponse.json({ ...result, mode });
  }

  // Web Push broadcast
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const message = typeof body.body === "string" ? body.body.trim() : "";
  const url = typeof body.url === "string" ? body.url.trim() : "/trending";
  const city =
    typeof body.city === "string" ? normalizeCityParam(body.city) : null;

  if (title.length < 2 || message.length < 4) {
    return NextResponse.json(
      { error: "Title and message body are required." },
      { status: 400 }
    );
  }

  try {
    const result = await sendWebPushBroadcast({
      title,
      body: message,
      url,
      city,
    });

    if (db) {
      await db.collection("push_broadcasts").insertOne({
        mode: "push",
        title: title.slice(0, 80),
        body: message.slice(0, 200),
        url,
        target: city ?? "All Ethiopia",
        sent: result.sent,
        failed: result.failed,
        deactivated: result.deactivated,
        createdAt: new Date(),
      });
    }

    return NextResponse.json({ ok: true, mode, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Push broadcast failed";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
