import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { recordAdminAudit } from "@/lib/admin-audit";
import { invalidateCatalogCache } from "@/lib/listings";
import { getMongoDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

function cleanHandle(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .trim()
    .replace(/^https?:\/\/(www\.)?t\.me\/(s\/)?/i, "")
    .replace(/^t\.me\/(s\/)?/i, "")
    .replace(/^@+/, "")
    .replace(/\/.*$/, "")
    .trim()
    .toLowerCase();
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

    const [discoveredDocs, shopDocs, blockedDocs] = await Promise.all([
      db
        .collection<{
          channel: string;
          name?: string;
          bio?: string | null;
          subscribersRaw?: string | null;
          sector?: string;
          qualityScore?: number;
          commerceScore?: number;
          commercePosts?: number;
          photoPosts?: number;
          totalPosts?: number;
          ethiopianSignal?: boolean;
          referencedBy?: string[];
          autoPromotedAt?: string | null;
          discoveredAt?: string | Date | null;
        }>("discovered_channels")
        .find({})
        .sort({ qualityScore: -1, commerceScore: -1 })
        .limit(250)
        .toArray(),
      db
        .collection<{ telegramHandle: string }>("shops")
        .find({}, { projection: { telegramHandle: 1 } })
        .toArray(),
      db
        .collection<{
          channel: string;
          reason?: string | null;
          blockedAt?: Date | string | null;
        }>("blocked_channels")
        .find({})
        .sort({ blockedAt: -1 })
        .limit(300)
        .toArray(),
    ]);

    const liveSet = new Set(shopDocs.map((s) => s.telegramHandle.toLowerCase()));
    const blockedSet = new Set(blockedDocs.map((b) => b.channel.toLowerCase()));

    const candidates = discoveredDocs
      .filter((d) => !blockedSet.has(d.channel.toLowerCase()))
      .map((d) => {
        const handle = d.channel.toLowerCase();
        return {
          channel: handle,
          name: d.name || `@${handle}`,
          bio: d.bio ?? null,
          subscribersRaw: d.subscribersRaw ?? null,
          sector: d.sector ?? "product",
          qualityScore: d.qualityScore ?? d.commerceScore ?? 0,
          commercePosts: d.commercePosts ?? 0,
          photoPosts: d.photoPosts ?? d.commercePosts ?? 0,
          totalPosts: d.totalPosts ?? 0,
          ethiopianSignal: d.ethiopianSignal === true,
          referencedBy: Array.isArray(d.referencedBy) ? d.referencedBy.slice(0, 5) : [],
          alreadyLive: liveSet.has(handle),
          autoPromotedAt: d.autoPromotedAt ?? null,
          discoveredAt: d.discoveredAt
            ? new Date(d.discoveredAt).toISOString()
            : null,
        };
      });

    const blocked = blockedDocs.map((b) => ({
      channel: b.channel.toLowerCase(),
      reason: b.reason ?? "Blocked by operator",
      blockedAt: b.blockedAt ? new Date(b.blockedAt).toISOString() : null,
    }));

    return NextResponse.json({ ok: true, candidates, blocked });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load discovery queue";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    action?: unknown;
    channel?: unknown;
    reason?: unknown;
  };
  const action =
    body.action === "approve" ||
    body.action === "block" ||
    body.action === "unblock"
      ? body.action
      : null;
  const channel = cleanHandle(body.channel);

  if (!action || !/^[a-z0-9_]{3,64}$/.test(channel)) {
    return NextResponse.json(
      { error: "Valid action (approve|block|unblock) and channel handle are required." },
      { status: 400 }
    );
  }

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json(
      { error: "MongoDB is not configured." },
      { status: 503 }
    );
  }

  const now = new Date();

  if (action === "approve") {
    const existingDiscovered = await db
      .collection<{ name?: string; bio?: string | null }>("discovered_channels")
      .findOne({ channel });

    await db.collection("shops").updateOne(
      { telegramHandle: channel },
      {
        $set: {
          isActive: true,
          syncTier: "hot",
          healthStatus: "healthy",
          consecutiveFailures: 0,
          backoffUntil: null,
          lastError: null,
          updatedAt: now,
        },
        $setOnInsert: {
          slug: channel,
          telegramHandle: channel,
          name: existingDiscovered?.name || `@${channel}`,
          bio: existingDiscovered?.bio ?? null,
          phone: null,
          location: null,
          syncMode: "preview",
          lastMessageId: null,
          claimed: false,
          featured: false,
          createdAt: now,
        },
      },
      { upsert: true }
    );

    await db.collection("sync_queue").updateOne(
      { channel, status: "queued" },
      {
        $set: {
          channel,
          priority: "high",
          status: "queued",
          requestedAt: now,
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true }
    );

    await db.collection("blocked_channels").deleteOne({ channel });
    invalidateCatalogCache();
    void recordAdminAudit({
      action: "discovery.approve",
      target: `@${channel}`,
      details: "Promoted to live Hot tier & queued for immediate sync",
      request,
    });
    return NextResponse.json({ ok: true, action, channel });
  }

  if (action === "block") {
    const reason =
      typeof body.reason === "string" && body.reason.trim()
        ? body.reason.trim().slice(0, 160)
        : "Blocked from discovery queue";

    await Promise.all([
      db.collection("blocked_channels").updateOne(
        { channel },
        {
          $set: {
            channel,
            reason,
            blockedAt: now,
            updatedAt: now,
          },
          $setOnInsert: { createdAt: now },
        },
        { upsert: true }
      ),
      db.collection("discovered_channels").deleteOne({ channel }),
      db
        .collection("shops")
        .updateOne(
          { telegramHandle: channel },
          { $set: { isActive: false, updatedAt: now } }
        ),
    ]);

    invalidateCatalogCache();
    void recordAdminAudit({
      action: "discovery.block",
      target: `@${channel}`,
      details: reason,
      request,
    });
    return NextResponse.json({ ok: true, action, channel });
  }

  // unblock
  await db.collection("blocked_channels").deleteOne({ channel });
  void recordAdminAudit({
    action: "discovery.unblock",
    target: `@${channel}`,
    request,
  });
  return NextResponse.json({ ok: true, action, channel });
}
