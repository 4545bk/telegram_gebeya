import { NextResponse } from "next/server";
import { invalidateCatalogCache } from "@/lib/listings";
import { getAuthenticatedMerchantChannel } from "@/lib/merchant-auth";
import { getMongoDb } from "@/lib/mongo";
import type { OfferStatus } from "@/lib/offers";
import { checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const ALLOWED_STATUSES = new Set<OfferStatus>([
  "pending",
  "accepted",
  "countered",
  "declined",
  "closed_sold",
]);

interface RouteContext {
  params: Promise<{ offerId: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  const channel = await getAuthenticatedMerchantChannel();
  if (!channel) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(request, {
    namespace: "merchant-offer-update",
    limit: 60,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many updates. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const { offerId } = await context.params;
  const cleanOfferId = decodeURIComponent(offerId).trim();
  if (!cleanOfferId) {
    return NextResponse.json({ error: "Invalid offer ID." }, { status: 400 });
  }

  const db = await getMongoDb().catch(() => null);
  if (!db) {
    return NextResponse.json(
      { error: "Database connection unavailable." },
      { status: 503 }
    );
  }

  const offersCol = db.collection<{
    offerId: string;
    channel: string;
    messageId: number;
  }>("offers");

  const existing = await offersCol.findOne({ offerId: cleanOfferId, channel });
  if (!existing) {
    return NextResponse.json({ error: "Offer not found." }, { status: 404 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const nextStatus =
    typeof body.status === "string" && ALLOWED_STATUSES.has(body.status as OfferStatus)
      ? (body.status as OfferStatus)
      : null;

  if (!nextStatus) {
    return NextResponse.json({ error: "Invalid offer status." }, { status: 400 });
  }

  const now = new Date();
  const updateSet: Record<string, unknown> = {
    status: nextStatus,
    updatedAt: now,
  };

  if (nextStatus === "countered" && body.counterPriceETB !== undefined) {
    const parsed = Number(body.counterPriceETB);
    if (!Number.isFinite(parsed) || parsed < 50 || parsed > 50_000_000) {
      return NextResponse.json(
        { error: "Enter a valid counter-offer price in ETB." },
        { status: 400 }
      );
    }
    updateSet.counterPriceETB = Math.round(parsed);
  }

  if (typeof body.merchantNote === "string") {
    updateSet.merchantNote = body.merchantNote.trim().slice(0, 200) || null;
  }

  await offersCol.updateOne({ offerId: cleanOfferId, channel }, { $set: updateSet });

  let productMarkedSold = false;
  if (nextStatus === "closed_sold") {
    await db
      .collection("products")
      .updateOne(
        { channel, messageId: existing.messageId },
        { $set: { status: "sold", updatedAt: now } }
      );
    invalidateCatalogCache();
    productMarkedSold = true;
  }

  return NextResponse.json({
    ok: true,
    offerId: cleanOfferId,
    status: nextStatus,
    productMarkedSold,
  });
}
