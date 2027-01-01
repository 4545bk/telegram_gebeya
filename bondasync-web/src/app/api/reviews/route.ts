import { NextResponse } from "next/server";
import { getMongoDb } from "@/lib/mongo";
import { checkRateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { getShopRatingSummary } from "@/lib/reviews";

export const dynamic = "force-dynamic";

const HANDLE_REGEX = /^[a-z0-9_]{3,64}$/i;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const channel = (url.searchParams.get("channel") ?? "")
    .trim()
    .replace(/^@+/, "")
    .toLowerCase();
  if (!HANDLE_REGEX.test(channel)) {
    return NextResponse.json({ error: "Invalid channel" }, { status: 400 });
  }

  const summary = await getShopRatingSummary(channel);
  return NextResponse.json({
    ok: true,
    channel,
    ratingValue: summary?.ratingValue ?? null,
    reviewCount: summary?.reviewCount ?? 0,
    recentReviews: summary?.recentReviews ?? [],
  });
}

export async function POST(request: Request) {
  const limit = checkRateLimit(request, {
    namespace: "shop-reviews",
    limit: 5,
    windowMs: 60 * 60 * 1000,
  });
  if (!limit.allowed) {
    return rateLimitedResponse(limit.retryAfterSeconds);
  }

  const body = (await request.json().catch(() => null)) as {
    channel?: unknown;
    rating?: unknown;
    authorName?: unknown;
    comment?: unknown;
  } | null;

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const channel =
    typeof body.channel === "string"
      ? body.channel.trim().replace(/^@+/, "").toLowerCase()
      : "";
  const rating =
    typeof body.rating === "number" ? Math.round(body.rating) : Number.NaN;
  const authorName =
    typeof body.authorName === "string"
      ? body.authorName.trim().slice(0, 48)
      : "Ethiopian Buyer";
  const comment =
    typeof body.comment === "string" ? body.comment.trim().slice(0, 280) : "";

  if (!HANDLE_REGEX.test(channel)) {
    return NextResponse.json({ error: "Invalid shop handle." }, { status: 400 });
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json(
      { error: "Select a star rating between 1 and 5." },
      { status: 400 }
    );
  }
  if (comment.length < 4) {
    return NextResponse.json(
      { error: "Please write a short comment (at least 4 characters)." },
      { status: 400 }
    );
  }

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json(
      { error: "Reviews storage unavailable." },
      { status: 503 }
    );
  }

  await db.collection("shop_reviews").insertOne({
    channel,
    rating,
    authorName: authorName || "Ethiopian Buyer",
    comment,
    hidden: false,
    createdAt: new Date(),
  });

  const summary = await getShopRatingSummary(channel);
  return NextResponse.json({ ok: true, summary }, { status: 201 });
}
