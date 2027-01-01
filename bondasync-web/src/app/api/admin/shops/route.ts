import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { recordAdminAudit } from "@/lib/admin-audit";
import { invalidateCatalogCache } from "@/lib/listings";
import { getMongoDb } from "@/lib/mongo";
import { computeChannelTrustScore } from "@/lib/trust";

export const dynamic = "force-dynamic";

function normalizeTelegramHandle(input: string): string {
  return input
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

    const [shopDocs, productAgg] = await Promise.all([
      db
        .collection<{
          telegramHandle: string;
          name?: string;
          bio?: string | null;
          location?: string | null;
          isActive?: boolean;
          claimed?: boolean;
          featured?: boolean;
          botConnected?: boolean;
          syncMode?: string;
          syncTier?: "hot" | "warm" | "cold";
          healthStatus?: string;
          consecutiveFailures?: number;
          backoffUntil?: Date | string | null;
          lastError?: string | null;
          lastSyncedAt?: Date | string | null;
          claimRequestedAt?: Date | string | null;
          claimContact?: string | null;
        }>("shops")
        .find({})
        .sort({ featured: -1, lastSyncedAt: -1 })
        .limit(1000)
        .toArray(),
      db
        .collection("products")
        .aggregate<{
          _id: string;
          total: number;
          available: number;
          lastPostedAt: Date | string | null;
        }>([
          { $match: { isProduct: { $ne: false }, archived: { $ne: true } } },
          {
            $group: {
              _id: "$channel",
              total: { $sum: 1 },
              available: {
                $sum: { $cond: [{ $eq: ["$status", "available"] }, 1, 0] },
              },
              lastPostedAt: { $max: "$postedAt" },
            },
          },
        ])
        .toArray(),
    ]);

    const aggMap = new Map(productAgg.map((row) => [row._id, row]));

    const shops = shopDocs.map((s) => {
      const handle = s.telegramHandle.toLowerCase();
      const stats = aggMap.get(handle) ?? {
        total: 0,
        available: 0,
        lastPostedAt: null,
      };
      const lastActiveAt = stats.lastPostedAt
        ? new Date(stats.lastPostedAt).toISOString()
        : s.lastSyncedAt
          ? new Date(s.lastSyncedAt).toISOString()
          : null;

      const trust = computeChannelTrustScore({
        claimed: s.claimed === true,
        botConnected: s.botConnected === true || s.syncMode === "bot",
        totalCount: stats.total,
        availableCount: stats.available,
        lastActiveAt,
        items: [],
      });

      return {
        channel: handle,
        name: s.name || `@${handle}`,
        location: s.location ?? null,
        isActive: s.isActive !== false,
        claimed: s.claimed === true,
        featured: s.featured === true,
        botConnected: s.botConnected === true || s.syncMode === "bot",
        syncTier: (s.syncTier ?? "warm") as "hot" | "warm" | "cold",
        healthStatus: s.healthStatus ?? "healthy",
        consecutiveFailures: s.consecutiveFailures ?? 0,
        backoffUntil: s.backoffUntil
          ? new Date(s.backoffUntil).toISOString()
          : null,
        lastError: s.lastError ?? null,
        lastSyncedAt: s.lastSyncedAt
          ? new Date(s.lastSyncedAt).toISOString()
          : null,
        lastActiveAt,
        totalProducts: stats.total,
        availableProducts: stats.available,
        trustScore: trust.trustScore,
        trustTier: trust.trustTier,
        claimRequestedAt: s.claimRequestedAt
          ? new Date(s.claimRequestedAt).toISOString()
          : null,
        claimContact: s.claimContact ?? null,
      };
    });

    return NextResponse.json({ ok: true, shops });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load shops directory";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    channel?: unknown;
    featured?: unknown;
    syncTier?: unknown;
  };
  const rawChannel = typeof body.channel === "string" ? body.channel : "";
  const channel = normalizeTelegramHandle(rawChannel);

  if (!/^[a-z0-9_]{3,64}$/.test(channel)) {
    return NextResponse.json(
      {
        error:
          "Enter a valid public Telegram channel handle (e.g. @addisphones or https://t.me/addisphones).",
      },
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

  const syncTier =
    body.syncTier === "hot" || body.syncTier === "cold" ? body.syncTier : "hot";

  const now = new Date();
  await db.collection("shops").updateOne(
    { telegramHandle: channel },
    {
      $set: {
        isActive: true,
        featured: body.featured === true,
        syncTier,
        healthStatus: "healthy",
        consecutiveFailures: 0,
        backoffUntil: null,
        lastError: null,
        updatedAt: now,
      },
      $setOnInsert: {
        slug: channel,
        telegramHandle: channel,
        name: `@${channel}`,
        bio: null,
        phone: null,
        location: null,
        syncMode: "preview",
        lastMessageId: null,
        claimed: false,
        createdAt: now,
      },
    },
    { upsert: true }
  );

  invalidateCatalogCache();
  void recordAdminAudit({
    action: "shop.add",
    target: `@${channel}`,
    details: `tier=${syncTier}, featured=${body.featured === true}`,
    request,
  });

  return NextResponse.json({ ok: true, channel }, { status: 201 });
}
