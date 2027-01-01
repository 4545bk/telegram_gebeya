import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getMongoDb } from "@/lib/mongo";
import { callTelegramApi } from "@/lib/telegram-bot";

export const dynamic = "force-dynamic";

function getStartDate7d(): string {
  const addisMs = Date.now() - 6 * 24 * 60 * 60 * 1000 + 3 * 60 * 60 * 1000;
  return new Date(addisMs).toISOString().slice(0, 10);
}

/**
 * Mission 44: Automated Sunday Merchant Performance Digest via @HuluTeraBot.
 * DMs claimed Ethiopian shop owners their weekly free views & Telegram clickouts
 * and encourages adding `hulutera.com/s/<handle>` to their TikTok/Telegram bio.
 */
export async function POST(request: Request) {
  const expected =
    process.env.CRON_SECRET?.trim() ||
    process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  const provided =
    request.headers.get("x-cron-secret")?.trim() ??
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ??
    "";
  const cronOk =
    Boolean(expected) &&
    provided.length === expected!.length &&
    timingSafeEqual(Buffer.from(provided), Buffer.from(expected!));
  const authorized = cronOk || (await isAdminAuthenticated());

  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const dryRun = url.searchParams.get("dryRun") === "1";

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json(
      { error: "MongoDB is not configured." },
      { status: 503 }
    );
  }

  const start7 = getStartDate7d();
  const claimedShops = await db
    .collection<{
      telegramHandle: string;
      ownerTelegramChatId?: string | number | null;
    }>("shops")
    .find({
      claimed: true,
      ownerTelegramChatId: { $exists: true, $ne: null },
    })
    .limit(200)
    .toArray();

  if (claimedShops.length === 0) {
    return NextResponse.json({
      ok: true,
      dryRun,
      targeted: 0,
      sent: 0,
      note: "No claimed shops with linked Telegram chat IDs yet.",
    });
  }

  const handles = claimedShops.map((s) => s.telegramHandle.toLowerCase());
  const statsRows = await db
    .collection("shop_stats_daily")
    .aggregate<{ _id: string; views: number; clicks: number }>([
      { $match: { channel: { $in: handles }, date: { $gte: start7 } } },
      {
        $group: {
          _id: "$channel",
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
    .toArray();

  const statsMap = new Map(statsRows.map((r) => [r._id.toLowerCase(), r]));
  let sent = 0;

  for (const shop of claimedShops) {
    const handle = shop.telegramHandle.toLowerCase();
    const stat = statsMap.get(handle) ?? { views: 0, clicks: 0 };
    if (stat.views === 0 && stat.clicks === 0) continue;

    const text = [
      `📊 <b>Weekly HuluTera Report for @${handle}</b>`,
      "",
      `👀 <b>${stat.views.toLocaleString("en-US")}</b> buyer views this week`,
      `💬 <b>${stat.clicks.toLocaleString("en-US")}</b> direct Telegram clicks`,
      "",
      `🚀 Put <code>hulutera.com/s/${handle}</code> in your TikTok & Telegram bio to double your free Ethiopian buyers!`,
      `🇪🇹 <i>ሁሉ ተራ — የኢትዮጵያ ቴሌግራም ገበያ</i>`,
    ].join("\n");

    if (!dryRun && shop.ownerTelegramChatId) {
      const res = await callTelegramApi("sendMessage", {
        chat_id: shop.ownerTelegramChatId,
        text,
        parse_mode: "HTML",
      });
      if (res.ok) sent += 1;
    } else if (dryRun) {
      sent += 1;
    }
  }

  return NextResponse.json({
    ok: true,
    dryRun,
    targeted: claimedShops.length,
    sent,
  });
}
