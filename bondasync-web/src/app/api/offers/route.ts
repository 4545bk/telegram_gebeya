import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getMongoDb } from "@/lib/mongo";
import { buildOfferTelegramDeepLink, validateOfferPayload } from "@/lib/offers";
import { checkRateLimit } from "@/lib/rate-limit";
import { callTelegramApi } from "@/lib/telegram-bot";

export const dynamic = "force-dynamic";

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
  "https://telegram-gebeya.vercel.app"
).replace(/\/+$/, "");

export async function POST(request: Request) {
  const rl = checkRateLimit(request, {
    namespace: "buyer-offers",
    limit: 12,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many offers sent. Please wait a minute before trying again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const validated = validateOfferPayload(body);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  const { channel, messageId, offeredPriceETB, buyerName, buyerContact, note } =
    validated.data;

  const db = await getMongoDb().catch(() => null);
  if (!db) {
    return NextResponse.json(
      { error: "Database connection unavailable." },
      { status: 503 }
    );
  }

  const product = await db
    .collection<{
      title?: string | null;
      priceETB?: number | null;
      status?: string;
    }>("products")
    .findOne({ channel, messageId });

  if (!product) {
    return NextResponse.json({ error: "Listing not found." }, { status: 404 });
  }

  const productTitle = product.title?.trim() || `Listing #${messageId}`;
  const listedPriceETB =
    typeof product.priceETB === "number" ? product.priceETB : null;
  const offerId = randomUUID();
  const now = new Date();

  await db.collection("offers").insertOne({
    offerId,
    channel,
    messageId,
    productTitle,
    listedPriceETB,
    offeredPriceETB,
    buyerName,
    buyerContact,
    note,
    status: "pending",
    counterPriceETB: null,
    merchantNote: null,
    createdAt: now,
    updatedAt: now,
  });

  // Notify verified/bot-connected seller immediately via Telegram Bot DM
  const shopDoc = await db
    .collection<{ claimedByTelegramId?: number | null }>("shops")
    .findOne({ telegramHandle: channel });

  let notifiedSeller = false;
  if (typeof shopDoc?.claimedByTelegramId === "number") {
    const dmRes = await callTelegramApi("sendMessage", {
      chat_id: shopDoc.claimedByTelegramId,
      text: [
        `🤝 New Offer on @${channel}!`,
        `Item: ${productTitle}`,
        listedPriceETB
          ? `Listed: ${listedPriceETB.toLocaleString("en-US")} ETB → Offer: ${offeredPriceETB.toLocaleString("en-US")} ETB`
          : `Offer: ${offeredPriceETB.toLocaleString("en-US")} ETB`,
        `Buyer: ${buyerName ? `${buyerName} (${buyerContact})` : buyerContact}`,
        note ? `Note: ${note}` : null,
      ]
        .filter(Boolean)
        .join("\n"),
      reply_markup: {
        inline_keyboard: [
          [{ text: "Open Merchant Inbox", url: `${SITE_URL}/merchant` }],
        ],
      },
    });
    notifiedSeller = dmRes.ok;
  }

  const telegramDeepLink = buildOfferTelegramDeepLink({
    channel,
    messageId,
    title: productTitle,
    offeredPriceETB,
    note,
  });

  return NextResponse.json({
    ok: true,
    offerId,
    notifiedSeller,
    telegramDeepLink,
  });
}
