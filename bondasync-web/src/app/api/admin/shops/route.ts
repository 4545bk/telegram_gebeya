import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { invalidateCatalogCache } from "@/lib/listings";
import { getMongoDb } from "@/lib/mongo";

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

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    channel?: unknown;
    featured?: unknown;
  };
  const rawChannel = typeof body.channel === "string" ? body.channel : "";
  const channel = normalizeTelegramHandle(rawChannel);

  if (!/^[a-z0-9_]{3,64}$/.test(channel)) {
    return NextResponse.json(
      { error: "Enter a valid public Telegram channel handle (e.g. @addisphones or https://t.me/addisphones)." },
      { status: 400 }
    );
  }

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json({ error: "MongoDB is not configured." }, { status: 503 });
  }

  const now = new Date();
  await db.collection("shops").updateOne(
    { telegramHandle: channel },
    {
      $set: {
        isActive: true,
        featured: body.featured === true,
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
  return NextResponse.json({ ok: true, channel }, { status: 201 });
}
