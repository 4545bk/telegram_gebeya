import { NextResponse } from "next/server";
import { normalizeCityParam } from "@/lib/cities";
import { getMongoDb } from "@/lib/mongo";
import {
  getVapidPublicKey,
  isPushConfigured,
  validatePushSubscription,
} from "@/lib/push";
import { checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    configured: isPushConfigured(),
    publicKey: getVapidPublicKey(),
  });
}

export async function POST(request: Request) {
  const rl = checkRateLimit(request, {
    namespace: "push-subscribe",
    limit: 15,
    windowMs: 10 * 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many subscription requests. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const valid = validatePushSubscription(body.subscription ?? body);
  if (!valid) {
    return NextResponse.json(
      { error: "Invalid push subscription payload." },
      { status: 400 }
    );
  }

  const city =
    typeof body.city === "string" ? normalizeCityParam(body.city) : null;
  const locale = body.locale === "am" ? "am" : "en";

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json(
      { error: "Database temporarily unavailable." },
      { status: 503 }
    );
  }

  const now = new Date();
  await db.collection("push_subscriptions").updateOne(
    { endpoint: valid.endpoint },
    {
      $set: {
        endpoint: valid.endpoint,
        keys: valid.keys,
        city,
        locale,
        active: true,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true }
  );

  return NextResponse.json({ ok: true, subscribed: true }, { status: 201 });
}

export async function DELETE(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const endpoint =
    typeof body.endpoint === "string" ? body.endpoint.trim() : "";
  if (!endpoint) {
    return NextResponse.json({ error: "endpoint is required." }, { status: 400 });
  }

  const db = await getMongoDb();
  if (db) {
    await db
      .collection("push_subscriptions")
      .updateOne(
        { endpoint },
        { $set: { active: false, updatedAt: new Date() } }
      );
  }

  return NextResponse.json({ ok: true, unsubscribed: true });
}
