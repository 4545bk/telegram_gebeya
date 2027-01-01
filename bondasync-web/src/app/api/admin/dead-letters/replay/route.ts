import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { recordAdminAudit } from "@/lib/admin-audit";
import { invalidateCatalogCache } from "@/lib/listings";
import { getMongoDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getMongoDb().catch(() => null);
  if (!db) {
    return NextResponse.json(
      { error: "Database connection unavailable." },
      { status: 503 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    channel?: unknown;
    replayAll?: unknown;
  };

  const now = new Date();
  const shopsCol = db.collection<{
    telegramHandle: string;
    consecutiveFailures?: number;
    backoffUntil?: Date | null;
  }>("shops");
  const queueCol = db.collection("sync_queue");

  let replayedChannels: string[] = [];

  if (body.replayAll === true) {
    const failed = await shopsCol
      .find({
        $or: [
          { consecutiveFailures: { $gt: 0 } },
          { backoffUntil: { $gt: now } },
          { healthStatus: { $in: ["degraded", "cooldown", "error"] } },
        ],
      })
      .project<{ telegramHandle: string }>({ telegramHandle: 1 })
      .toArray();
    replayedChannels = failed.map((s) => s.telegramHandle.toLowerCase());
  } else if (typeof body.channel === "string" && body.channel.trim()) {
    const clean = body.channel.trim().replace(/^@+/, "").toLowerCase();
    if (!/^[a-z0-9_]{3,64}$/.test(clean)) {
      return NextResponse.json({ error: "Invalid channel handle." }, { status: 400 });
    }
    replayedChannels = [clean];
  } else {
    return NextResponse.json(
      { error: "Provide a channel handle or set replayAll: true." },
      { status: 400 }
    );
  }

  if (replayedChannels.length === 0) {
    return NextResponse.json({ ok: true, replayedCount: 0, channels: [] });
  }

  await shopsCol.updateMany(
    { telegramHandle: { $in: replayedChannels } },
    {
      $set: {
        healthStatus: "healthy",
        consecutiveFailures: 0,
        backoffUntil: null,
        lastError: null,
        isActive: true,
        updatedAt: now,
      },
    }
  );

  await queueCol.bulkWrite(
    replayedChannels.map((ch) => ({
      updateOne: {
        filter: { channel: ch, status: "queued" },
        update: {
          $set: {
            channel: ch,
            priority: "high",
            status: "queued",
            requestedAt: now,
            updatedAt: now,
          },
          $setOnInsert: { createdAt: now },
        },
        upsert: true,
      },
    }))
  );

  invalidateCatalogCache();
  void recordAdminAudit({
    action: "sync.dead_letter_replay",
    target: body.replayAll === true ? "all_failing" : `@${replayedChannels[0]}`,
    details: `Replayed ${replayedChannels.length} channel(s)`,
    request,
  });

  return NextResponse.json({
    ok: true,
    replayedCount: replayedChannels.length,
    channels: replayedChannels,
  });
}
