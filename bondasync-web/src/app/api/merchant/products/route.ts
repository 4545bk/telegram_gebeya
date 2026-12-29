import { NextResponse } from "next/server";
import {
  CATEGORIES,
  invalidateCatalogCache,
  normalizePostType,
  type Category,
  type Condition,
} from "@/lib/listings";
import { getAuthenticatedMerchantChannel } from "@/lib/merchant-auth";
import { getMongoDb } from "@/lib/mongo";
import { checkRateLimit } from "@/lib/rate-limit";
import { callTelegramApi } from "@/lib/telegram-bot";

export const dynamic = "force-dynamic";

const VALID_CONDITIONS = new Set<Condition>(["new", "used", "thrift", "unknown"]);

function cleanText(val: unknown, maxLen: number): string | null {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

function cleanHttpUrl(val: unknown): string | null {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString().slice(0, 500);
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const channel = await getAuthenticatedMerchantChannel();
  if (!channel) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(request, {
    namespace: "merchant-publish",
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many listings published. Please wait a minute." },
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

  const title = cleanText(body.title, 120);
  if (!title || title.length < 3) {
    return NextResponse.json(
      { error: "Title must be at least 3 characters." },
      { status: 400 }
    );
  }

  const postType = normalizePostType(
    typeof body.postType === "string" ? body.postType : "product"
  );
  const rawCategory =
    typeof body.category === "string" ? body.category.trim().toLowerCase() : "other";
  const category: Category = (CATEGORIES as readonly string[]).includes(rawCategory)
    ? (rawCategory as Category)
    : "other";

  let priceETB: number | null = null;
  if (body.priceETB !== undefined && body.priceETB !== null && body.priceETB !== "") {
    const parsed = Number(body.priceETB);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 50_000_000) {
      return NextResponse.json(
        { error: "Price must be a valid ETB amount." },
        { status: 400 }
      );
    }
    priceETB = Math.round(parsed);
  }

  const rawCondition =
    typeof body.condition === "string" ? body.condition.trim().toLowerCase() : "unknown";
  const condition: Condition = VALID_CONDITIONS.has(rawCondition as Condition)
    ? (rawCondition as Condition)
    : "unknown";

  const size = cleanText(body.size, 30);
  const brand = cleanText(body.brand, 50);
  const color = cleanText(body.color, 30);
  const location = cleanText(body.location, 80);
  const phone = cleanText(body.phone, 32);
  const organization = cleanText(body.organization, 80);
  const deadline = cleanText(body.deadline, 40);
  const employmentType = cleanText(body.employmentType, 40);
  const applyUrl = cleanHttpUrl(body.applyUrl);
  const imageUrl = cleanHttpUrl(body.imageUrl);
  const description = cleanText(body.description, 1200);
  const pinned = body.pinned === true;
  const crossPostRequested = body.crossPostToTelegram === true;

  const captionLines = [
    title,
    priceETB !== null ? `Price: ${priceETB.toLocaleString("en-US")} ETB` : null,
    size ? `Size: ${size}` : null,
    location ? `Location: ${location}` : null,
    phone ? `Phone: ${phone}` : null,
    description,
  ].filter(Boolean);
  const rawCaption = captionLines.join("\n");

  const productsCol = db.collection("products");
  const latestDoc = await productsCol
    .find({ channel })
    .project<{ messageId?: number }>({ messageId: 1 })
    .sort({ messageId: -1 })
    .limit(1)
    .toArray();
  const maxExisting = latestDoc[0]?.messageId ?? 0;

  let messageId = Math.max(maxExisting + 1, Math.floor(Date.now() / 1000));
  let postUrl = `https://t.me/${channel}`;
  let crossPosted = false;

  if (crossPostRequested) {
    const shopDoc = await db
      .collection<{ botConnected?: boolean; syncMode?: string }>("shops")
      .findOne({ telegramHandle: channel });
    const canBotPost =
      shopDoc?.botConnected === true || shopDoc?.syncMode === "bot";

    if (canBotPost) {
      const tgResult = imageUrl
        ? await callTelegramApi<{ message_id?: number }>("sendPhoto", {
            chat_id: `@${channel}`,
            photo: imageUrl,
            caption: rawCaption.slice(0, 1000),
          })
        : await callTelegramApi<{ message_id?: number }>("sendMessage", {
            chat_id: `@${channel}`,
            text: rawCaption.slice(0, 4000),
          });

      if (tgResult.ok && typeof tgResult.result?.message_id === "number") {
        messageId = tgResult.result.message_id;
        postUrl = `https://t.me/${channel}/${messageId}`;
        crossPosted = true;
      }
    }
  }

  const now = new Date();
  const images = imageUrl ? [imageUrl] : [];

  await productsCol.updateOne(
    { channel, messageId },
    {
      $set: {
        channel,
        messageId,
        postUrl,
        rawCaption,
        postedAt: now,
        viewsRaw: "1",
        images,
        sourcePhotoCount: images.length,
        aiExtracted: true,
        isProduct: true,
        postType,
        title,
        category,
        subCategory: null,
        size,
        brand,
        color,
        condition,
        priceETB,
        priceHistory:
          priceETB !== null && priceETB > 0
            ? [{ priceETB, recordedAt: now }]
            : [],
        currency: "ETB",
        phone,
        location,
        organization,
        deadline,
        employmentType,
        applyUrl,
        status: "available",
        pinned,
        archived: false,
        soldReports: 0,
        source: crossPosted ? "merchant_portal_crosspost" : "merchant_portal",
        updatedAt: now,
      },
      $setOnInsert: {
        createdAt: now,
      },
    },
    { upsert: true }
  );

  invalidateCatalogCache();

  return NextResponse.json({
    ok: true,
    channel,
    messageId,
    postUrl,
    crossPosted,
  });
}
