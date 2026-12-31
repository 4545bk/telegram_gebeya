import { NextResponse } from "next/server";
import {
  parseSubmittedHandle,
  verifyPublicTelegramChannel,
} from "@/lib/channel-submit";
import { normalizeCityParam } from "@/lib/cities";
import { invalidateCatalogCache, normalizePostType } from "@/lib/listings";
import { getMongoDb } from "@/lib/mongo";
import { checkRateLimit } from "@/lib/rate-limit";
import { sendAdminTelegramAlert } from "@/lib/security-alerts";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const rl = checkRateLimit(request, {
    namespace: "channel-submit",
    limit: 6,
    windowMs: 10 * 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error:
          "Too many channel submissions from this connection. Please wait a few minutes and try again.",
      },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const rawHandle = typeof body.channel === "string" ? body.channel : "";
  const parsed = parseSubmittedHandle(rawHandle);
  if (!parsed.handle) {
    return NextResponse.json(
      { error: parsed.error ?? "Invalid Telegram channel handle." },
      { status: 400 }
    );
  }
  const channel = parsed.handle;

  const city =
    typeof body.city === "string" ? normalizeCityParam(body.city) : null;
  const primarySector =
    typeof body.sector === "string" ? normalizePostType(body.sector) : "product";
  const contact =
    typeof body.contact === "string" ? body.contact.trim().slice(0, 80) : null;

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json(
      { error: "Database is temporarily unavailable. Please try again later." },
      { status: 503 }
    );
  }

  const shopsCol = db.collection("shops");
  const existing = await shopsCol.findOne<{
    telegramHandle: string;
    name?: string;
    isActive?: boolean;
  }>({ telegramHandle: channel });

  if (existing && existing.isActive !== false) {
    // Update city if not set yet, and immediately return live storefront URL
    if (city) {
      await shopsCol.updateOne(
        { telegramHandle: channel, $or: [{ location: null }, { location: "" }] },
        { $set: { location: city, updatedAt: new Date() } }
      );
    }
    return NextResponse.json({
      ok: true,
      alreadyIndexed: true,
      channel,
      name: existing.name || `@${channel}`,
      storefrontUrl: `/s/${channel}`,
    });
  }

  // Verify live that @channel is a real, active, safe public Telegram channel
  const verification = await verifyPublicTelegramChannel(channel);
  if (!verification.ok) {
    return NextResponse.json(
      { error: verification.reason ?? "Could not verify Telegram channel." },
      { status: 422 }
    );
  }

  const now = new Date();
  await shopsCol.updateOne(
    { telegramHandle: channel },
    {
      $set: {
        name: verification.name ?? `@${channel}`,
        bio: verification.bio ?? null,
        location: city,
        primarySector,
        isActive: true,
        healthStatus: "healthy",
        consecutiveFailures: 0,
        backoffUntil: null,
        lastError: null,
        submittedContact: contact || null,
        updatedAt: now,
      },
      $setOnInsert: {
        slug: channel,
        telegramHandle: channel,
        phone: null,
        syncMode: "preview",
        lastMessageId: null,
        claimed: false,
        featured: false,
        source: "public_submission",
        createdAt: now,
      },
    },
    { upsert: true }
  );

  // Queue immediate high-priority sync matching bondasync-ingest sync_queue schema
  await db.collection("sync_queue").updateOne(
    { channel, status: "queued" },
    {
      $set: {
        channel,
        status: "queued",
        reason: "public_submission",
        requestedAt: now,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true }
  );

  invalidateCatalogCache();

  void sendAdminTelegramAlert({
    severity: "info",
    title: "New Ethiopian Shop Submitted",
    details: [
      `Channel: @${channel} (${verification.name ?? channel})`,
      `City: ${city ?? "All Ethiopia"}`,
      `Sector: ${primarySector}`,
      `Detected posts: ${verification.postCount ?? 0}`,
      ...(contact ? [`Contact: ${contact}`] : []),
    ],
    actionUrl: `/s/${channel}`,
    actionLabel: "View Storefront",
  });

  return NextResponse.json(
    {
      ok: true,
      alreadyIndexed: false,
      channel,
      name: verification.name ?? `@${channel}`,
      city,
      postCount: verification.postCount ?? 0,
      storefrontUrl: `/s/${channel}`,
    },
    { status: 201 }
  );
}
