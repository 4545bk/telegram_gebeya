import { NextResponse } from "next/server";
import { CATEGORIES, invalidateCatalogCache, type Category } from "@/lib/listings";
import { getAuthenticatedMerchantChannel } from "@/lib/merchant-auth";
import { getMongoDb } from "@/lib/mongo";
import { checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ messageId: string }>;
}

interface ExistingProductDoc {
  channel: string;
  messageId: number;
  priceETB?: number | null;
  priceHistory?: Array<{ priceETB: number; recordedAt?: Date | string }>;
}

function cleanNullableText(val: unknown, maxLen: number): string | null | undefined {
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (typeof val !== "string") return undefined;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

export async function PATCH(request: Request, context: RouteContext) {
  const channel = await getAuthenticatedMerchantChannel();
  if (!channel) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(request, {
    namespace: "merchant-product-edit",
    limit: 60,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many edits. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const { messageId: rawMsgId } = await context.params;
  const messageId = Number.parseInt(rawMsgId, 10);
  if (!Number.isInteger(messageId) || messageId <= 0) {
    return NextResponse.json({ error: "Invalid listing ID." }, { status: 400 });
  }

  const db = await getMongoDb().catch(() => null);
  if (!db) {
    return NextResponse.json(
      { error: "Database connection unavailable." },
      { status: 503 }
    );
  }

  const productsCol = db.collection<ExistingProductDoc>("products");
  const existing = await productsCol.findOne({ channel, messageId });
  if (!existing) {
    return NextResponse.json({ error: "Listing not found." }, { status: 404 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const now = new Date();
  const setDoc: Record<string, unknown> = {
    updatedAt: now,
    aiExtracted: true,
  };

  if (typeof body.title === "string") {
    const clean = body.title.trim().slice(0, 120);
    if (clean.length < 2) {
      return NextResponse.json(
        { error: "Title must be at least 2 characters." },
        { status: 400 }
      );
    }
    setDoc.title = clean;
  }

  if (body.priceETB !== undefined) {
    if (body.priceETB === null || body.priceETB === "") {
      setDoc.priceETB = null;
    } else {
      const parsed = Number(body.priceETB);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 50_000_000) {
        return NextResponse.json(
          { error: "Invalid ETB price." },
          { status: 400 }
        );
      }
      const nextPrice = Math.round(parsed);
      setDoc.priceETB = nextPrice;

      // Record priceHistory so price drops automatically show Price Drop badges
      const prevPrice =
        typeof existing.priceETB === "number" && existing.priceETB > 0
          ? existing.priceETB
          : null;
      if (nextPrice > 0 && prevPrice !== nextPrice) {
        const history = Array.isArray(existing.priceHistory)
          ? [...existing.priceHistory]
          : [];
        if (history.length === 0 && prevPrice !== null) {
          history.push({ priceETB: prevPrice, recordedAt: now });
        }
        history.push({ priceETB: nextPrice, recordedAt: now });
        setDoc.priceHistory = history.slice(-12);
      }
    }
  }

  if (body.status === "available" || body.status === "sold") {
    setDoc.status = body.status;
  }

  if (typeof body.pinned === "boolean") {
    setDoc.pinned = body.pinned;
  }

  if (typeof body.archived === "boolean") {
    setDoc.archived = body.archived;
  }

  if (typeof body.category === "string") {
    const cat = body.category.trim().toLowerCase();
    if ((CATEGORIES as readonly string[]).includes(cat)) {
      setDoc.category = cat as Category;
    }
  }

  const size = cleanNullableText(body.size, 30);
  if (size !== undefined) setDoc.size = size;

  const location = cleanNullableText(body.location, 80);
  if (location !== undefined) setDoc.location = location;

  const brand = cleanNullableText(body.brand, 50);
  if (brand !== undefined) setDoc.brand = brand;

  await productsCol.updateOne({ channel, messageId }, { $set: setDoc });
  invalidateCatalogCache();

  return NextResponse.json({ ok: true, channel, messageId });
}
