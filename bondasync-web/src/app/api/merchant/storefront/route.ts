import { NextResponse } from "next/server";
import { invalidateCatalogCache } from "@/lib/listings";
import { getAuthenticatedMerchantChannel } from "@/lib/merchant-auth";
import { getMongoDb } from "@/lib/mongo";
import { checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

function cleanOptionalText(val: unknown, maxLen: number): string | null | undefined {
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (typeof val !== "string") return undefined;
  const trimmed = val.trim().replace(/\s+/g, " ");
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

export async function PATCH(request: Request) {
  const channel = await getAuthenticatedMerchantChannel();
  if (!channel) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(request, {
    namespace: "merchant-storefront",
    limit: 30,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many storefront updates. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const db = await getMongoDb().catch(() => null);
  if (!db) {
    return NextResponse.json(
      { error: "Database connection unavailable." },
      { status: 503 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const setDoc: Record<string, unknown> = {
    updatedAt: new Date(),
  };

  const name = cleanOptionalText(body.name, 80);
  if (name !== undefined) {
    setDoc.name = name || `@${channel}`;
  }
  const bio = cleanOptionalText(body.bio, 300);
  if (bio !== undefined) setDoc.bio = bio;

  const phone = cleanOptionalText(body.phone, 32);
  if (phone !== undefined) setDoc.phone = phone;

  const location = cleanOptionalText(body.location, 80);
  if (location !== undefined) setDoc.location = location;

  const deliveryNote = cleanOptionalText(body.deliveryNote, 200);
  if (deliveryNote !== undefined) setDoc.deliveryNote = deliveryNote;

  const announcement = cleanOptionalText(body.announcement, 180);
  if (announcement !== undefined) setDoc.announcement = announcement;

  const businessHours = cleanOptionalText(body.businessHours, 100);
  if (businessHours !== undefined) setDoc.businessHours = businessHours;

  const now = new Date();
  await db.collection("shops").updateOne(
    { telegramHandle: channel },
    {
      $set: setDoc,
      $setOnInsert: {
        telegramHandle: channel,
        isActive: true,
        claimed: true,
        createdAt: now,
      },
    },
    { upsert: true }
  );

  invalidateCatalogCache();

  return NextResponse.json({ ok: true, channel });
}
