import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { broadcastDailyDealsToChannel } from "@/lib/channel-broadcast";
import { getMongoDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

function isAuthorizedCron(request: Request): boolean {
  const expected =
    process.env.CRON_SECRET?.trim() ||
    process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!expected) return false;

  const authHeader = request.headers.get("authorization") || "";
  const bearer = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const headerSecret = request.headers.get("x-cron-secret")?.trim() || "";
  const provided = bearer || headerSecret;
  if (!provided) return false;

  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Scheduled Daily Deals Auto-Publisher (mirrors ethioxhub's Telegram public channel publisher).
 * Protected via Bearer CRON_SECRET / TELEGRAM_WEBHOOK_SECRET header.
 */
export async function POST(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await broadcastDailyDealsToChannel({ maxItems: 3 });
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, skipped: !process.env.TELEGRAM_DEALS_CHANNEL_ID, error: result.error },
      { status: 200 }
    );
  }

  const db = await getMongoDb().catch(() => null);
  if (db) {
    await db
      .collection("push_broadcasts")
      .insertOne({
        mode: "telegram_deals",
        title: `Auto Daily Deals (${result.postedCount} items)`,
        sent: result.postedCount,
        failed: 0,
        target: result.targetChannel,
        createdAt: new Date(),
      })
      .catch(() => undefined);
  }

  return NextResponse.json(result);
}
