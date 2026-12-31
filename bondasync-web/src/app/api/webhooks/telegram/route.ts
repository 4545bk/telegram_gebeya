import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { detectEthiopianCity } from "@/lib/cities";
import {
  invalidateCatalogCache,
  type Category,
  type Condition,
  type ListingStatus,
} from "@/lib/listings";
import { getMongoDb } from "@/lib/mongo";
import {
  handleBotMessage,
  handleInlineQuery,
  type TelegramBotMessage,
  type TelegramInlineQuery,
} from "@/lib/telegram-bot";
import { evaluateGroupMessage } from "@/lib/telegram-group";

export const dynamic = "force-dynamic";

interface TelegramPhotoSize {
  file_id: string;
  file_unique_id?: string;
  width: number;
  height: number;
  file_size?: number;
}

interface TelegramChannelPost {
  message_id: number;
  date?: number;
  edit_date?: number;
  caption?: string;
  text?: string;
  media_group_id?: string;
  photo?: TelegramPhotoSize[];
  chat?: {
    id: number;
    type: string;
    title?: string;
    username?: string;
  };
}

interface TelegramGroupMessage extends TelegramBotMessage {
  date?: number;
  edit_date?: number;
  caption?: string;
  media_group_id?: string;
  photo?: TelegramPhotoSize[];
  from?: {
    id: number;
    is_bot?: boolean;
    username?: string;
    first_name?: string;
  };
  chat: {
    id: number;
    type: string;
    title?: string;
    username?: string;
  };
}

interface TelegramWebhookUpdate {
  update_id?: number;
  channel_post?: TelegramChannelPost;
  edited_channel_post?: TelegramChannelPost;
  inline_query?: TelegramInlineQuery;
  message?: TelegramGroupMessage;
  edited_message?: TelegramGroupMessage;
}

const SOLD_REGEX = /sold\s*out|\bsold\b|ተሽጧል|ተሸጧል/i;
const PRODUCT_MARKER_REGEX =
  /\d{3,}|birr|br\b|etb|ብር|price|size|sold|ተሽጧል|ተሸጧል|iphone|samsung|sofa|toyota/i;

function safeSecretMatch(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

function computeContentHash(caption: string, photoCount: number): string {
  return createHash("sha256")
    .update(`${caption.trim()}||${photoCount}`)
    .digest("hex")
    .slice(0, 24);
}

function parsePriceETB(caption: string): number | null {
  const cleaned = caption
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/(?:\+?251|0)[79]\d{8}/g, " ");

  const explicit =
    cleaned.match(/(?:price|ዋጋ)\s*[:/\-=]?\s*(\d{1,3}(?:,\d{3})+|\d{3,7})/i) ??
    cleaned.match(/(\d{1,3}(?:,\d{3})+|\d{3,7})\s*(?:birr|br\b|etb|ብር)/i);

  if (explicit?.[1]) {
    const val = Number.parseInt(explicit[1].replace(/,/g, ""), 10);
    if (Number.isFinite(val) && val >= 50 && val <= 50_000_000) return val;
  }
  return null;
}

function parseCategory(caption: string): {
  category: Category;
  subCategory: string | null;
} {
  if (/iphone|samsung|galaxy|redmi|xiaomi|tecno|infinix|pixel|ስልክ/i.test(caption)) {
    return { category: "phones", subCategory: "smartphone" };
  }
  if (/laptop|macbook|hp\b|dell|lenovo|tv\b|playstation|ps5|airpods|speaker/i.test(caption)) {
    return { category: "electronics", subCategory: null };
  }
  if (/sofa|couch|bed|table|chair|wardrobe|desk|ሶፋ|አልጋ/i.test(caption)) {
    return { category: "furniture", subCategory: null };
  }
  if (/perfume|serum|lipstick|makeup|lotion|cosmetic|skincare/i.test(caption)) {
    return { category: "cosmetics", subCategory: null };
  }
  if (/toyota|vitz|corolla|suzuki|hyundai|rav4|መኪና/i.test(caption)) {
    return { category: "cars", subCategory: null };
  }
  if (/shoe|sneaker|boot|jordan|nike|adidas|converse|vans|ጫማ/i.test(caption)) {
    return { category: "shoes", subCategory: "sneakers" };
  }
  if (/jacket|coat|hoodie|sweater|blazer|jean|pant|dress|shirt|bag|bonda|thrift|ቦንዳ/i.test(caption)) {
    return { category: "fashion", subCategory: null };
  }
  if (/toy|lego|doll|kids/i.test(caption)) {
    return { category: "toys", subCategory: null };
  }
  return { category: "other", subCategory: null };
}

function parseCondition(caption: string): Condition {
  if (/\b(?:brand\s*new|sealed|boxed|new)\b|አዲስ/i.test(caption)) return "new";
  if (/\b(?:bonda|thrift|second\s*hand)\b|ቦንዳ/i.test(caption)) return "thrift";
  if (/\bused\b|ያገለገለ/i.test(caption)) return "used";
  return "unknown";
}

function parsePhone(caption: string): string | null {
  const match = caption.match(/(?:\+?251|0)([79]\d{8})/);
  return match?.[1] ? `+251${match[1]}` : null;
}

function parseSize(caption: string): string | null {
  const match = caption.match(/\bsize\s*[:/\-]?\s*([a-z0-9]+(?:[./\-][a-z0-9]+)?)/i);
  if (match?.[1]) return match[1].toUpperCase();
  const storage = caption.match(/\b(64|128|256|512)\s*gb\b/i);
  if (storage?.[1]) return `${storage[1]}GB`;
  return null;
}

function buildTitle(caption: string, category: Category, messageId: number): string {
  const line = caption
    .split("\n")
    .map((l) =>
      l
        .replace(/https?:\/\/\S+/gi, "")
        .replace(/[^\p{L}\p{N}\s'&-]/gu, " ")
        .replace(/\s+/g, " ")
        .trim()
    )
    .find(
      (l) =>
        l.length >= 3 &&
        !/^(?:price|size|sold|contact|dm|birr|etb)\b/i.test(l) &&
        !/^\d+$/.test(l)
    );
  if (line) return line.length > 64 ? `${line.slice(0, 61)}...` : line;
  return `${category.charAt(0).toUpperCase()}${category.slice(1)} #${messageId}`;
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    endpoint: "/api/webhooks/telegram",
    secretConfigured: Boolean(process.env.TELEGRAM_WEBHOOK_SECRET?.trim()),
    botTokenConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim()),
    capabilities: [
      "channel_post",
      "edited_channel_post",
      "group_buy_sell_message",
      "edited_group_message",
      "inline_query",
      "commands (/start, /search, /alert, /alerts, /verify, /login)",
    ],
  });
}

export async function POST(request: Request) {
  try {
    const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
    if (expectedSecret) {
      const provided = request.headers.get("x-telegram-bot-api-secret-token");
      if (!safeSecretMatch(provided, expectedSecret)) {
        return NextResponse.json({ error: "Invalid webhook secret" }, { status: 401 });
      }
    }

    const update = (await request.json().catch(() => null)) as TelegramWebhookUpdate | null;
    if (!update || typeof update !== "object") {
      return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
    }

    if (update.inline_query) {
      const res = await handleInlineQuery(update.inline_query);
      return NextResponse.json({
        ok: true,
        action: "inline_query",
        resultsCount: res.resultsCount,
      });
    }

    const groupOrPrivateMsg = update.edited_message ?? update.message;
    if (groupOrPrivateMsg) {
      const chatType = groupOrPrivateMsg.chat?.type;
      const msgText = (groupOrPrivateMsg.text ?? groupOrPrivateMsg.caption ?? "").trim();

      // Private chats or explicit slash commands -> Bot command handler
      if (
        chatType === "private" ||
        (!update.edited_message && /^\/(?:start|help|search|alert|alerts|verify|login)\b/i.test(msgText))
      ) {
        const res = await handleBotMessage(groupOrPrivateMsg);
        return NextResponse.json({
          ok: true,
          action: "bot_message",
          command: res.command,
        });
      }

      // Public Buy/Sell Supergroup Ingestion (e.g. t.me/usedphones1329)
      if (
        (chatType === "group" || chatType === "supergroup") &&
        groupOrPrivateMsg.chat?.username &&
        Number.isInteger(groupOrPrivateMsg.message_id)
      ) {
        const groupHandle = groupOrPrivateMsg.chat.username.trim().toLowerCase();
        const messageId = groupOrPrivateMsg.message_id;
        const photos = Array.isArray(groupOrPrivateMsg.photo) ? groupOrPrivateMsg.photo : [];
        const largestPhoto = photos.length > 0 ? photos[photos.length - 1] : null;
        const photoCount = largestPhoto ? 1 : 0;

        const db = await getMongoDb();
        if (!db) {
          return NextResponse.json({ ok: true, action: "ignored", reason: "mongodb_unconfigured" });
        }

        const now = new Date();
        const shopsCol = db.collection("shops");
        const productsCol = db.collection("products");
        const status: ListingStatus = SOLD_REGEX.test(msgText) ? "sold" : "available";

        if (update.edited_message) {
          const existing = await productsCol.findOne({ channel: groupHandle, messageId });
          if (existing) {
            const parsedPrice = parsePriceETB(msgText);
            const updateSet: Record<string, unknown> = {
              rawCaption: msgText,
              contentHash: computeContentHash(msgText, photoCount),
              status,
              updatedAt: now,
            };
            const updateOps: Record<string, unknown> = { $set: updateSet };
            if (
              parsedPrice !== null &&
              typeof existing.priceETB === "number" &&
              parsedPrice !== existing.priceETB
            ) {
              updateSet.priceETB = parsedPrice;
              updateOps.$push = { priceHistory: { priceETB: parsedPrice, recordedAt: now } };
            }
            await productsCol.updateOne({ channel: groupHandle, messageId }, updateOps);
            invalidateCatalogCache();
            return NextResponse.json({
              ok: true,
              action: "group_updated",
              channel: groupHandle,
              messageId,
              status,
            });
          }
          return NextResponse.json({ ok: true, action: "ignored", reason: "group_edit_not_indexed" });
        }

        const evaluation = evaluateGroupMessage({
          text: msgText,
          hasPhoto: photoCount > 0,
          senderUsername: groupOrPrivateMsg.from?.username,
          senderIsBot: groupOrPrivateMsg.from?.is_bot,
        });

        if (!evaluation.accepted) {
          return NextResponse.json({
            ok: true,
            action: "ignored",
            reason: evaluation.reason ?? "group_noise",
          });
        }

        const groupDoc = await shopsCol.findOneAndUpdate(
          { telegramHandle: groupHandle },
          {
            $set: {
              name: groupOrPrivateMsg.chat.title?.trim() || `@${groupHandle}`,
              syncMode: "bot",
              botConnected: true,
              isGroup: true,
              lastSyncedAt: now,
              lastSuccessAt: now,
              healthStatus: "healthy",
              consecutiveFailures: 0,
              backoffUntil: null,
              updatedAt: now,
            },
            $setOnInsert: {
              slug: groupHandle,
              telegramHandle: groupHandle,
              bio: "Open community Buy & Sell Telegram group",
              phone: null,
              location: evaluation.city,
              lastMessageId: messageId,
              claimed: false,
              featured: false,
              isActive: true,
              createdAt: now,
            },
          },
          { upsert: true, returnDocument: "after" }
        );

        const { category, subCategory } = parseCategory(msgText);
        const title = buildTitle(msgText, category, messageId);
        const postedAt = groupOrPrivateMsg.date
          ? new Date(groupOrPrivateMsg.date * 1000)
          : now;

        await productsCol.updateOne(
          { channel: groupHandle, messageId },
          {
            $set: {
              shopId: groupDoc?._id ?? null,
              channel: groupHandle,
              messageId,
              postUrl: `https://t.me/${groupHandle}/${messageId}`,
              rawCaption: msgText,
              contentHash: computeContentHash(msgText, photoCount),
              postedAt,
              source: "telegram_group",
              sourceType: "group",
              sellerHandle: evaluation.sellerHandle,
              telegramFileId: largestPhoto?.file_id ?? null,
              mediaGroupId: groupOrPrivateMsg.media_group_id ?? null,
              aiExtracted: false,
              extractionMethod: "fast-path",
              isProduct: true,
              title,
              category,
              subCategory,
              size: parseSize(msgText),
              condition: parseCondition(msgText),
              priceETB: evaluation.priceETB,
              currency: "ETB",
              phone: evaluation.phone,
              location: evaluation.city,
              status,
              updatedAt: now,
            },
            $setOnInsert: {
              viewsRaw: null,
              images: [],
              sourcePhotoCount: photoCount,
              brand: null,
              color: null,
              soldReports: 0,
              priceHistory:
                evaluation.priceETB !== null
                  ? [{ priceETB: evaluation.priceETB, recordedAt: now }]
                  : [],
              createdAt: now,
            },
          },
          { upsert: true }
        );

        invalidateCatalogCache();
        return NextResponse.json({
          ok: true,
          action: "group_upserted",
          channel: groupHandle,
          messageId,
          category,
          city: evaluation.city,
          sellerHandle: evaluation.sellerHandle,
          status,
        });
      }

      return NextResponse.json({ ok: true, action: "ignored", reason: "unsupported_chat" });
    }

    const isEdit = Boolean(update.edited_channel_post);
    const post = update.edited_channel_post ?? update.channel_post;
    if (!post || !post.chat?.username || !Number.isInteger(post.message_id)) {
      return NextResponse.json({ ok: true, action: "ignored", reason: "no_public_channel_post" });
    }

    const channel = post.chat.username.trim().toLowerCase();
    const messageId = post.message_id;
    const rawCaption = (post.caption ?? post.text ?? "").trim();
    const photos = Array.isArray(post.photo) ? post.photo : [];
    const largestPhoto = photos.length > 0 ? photos[photos.length - 1] : null;
    const photoCount = largestPhoto ? 1 : 0;

    const db = await getMongoDb();
    if (!db) {
      return NextResponse.json({
        ok: true,
        action: "ignored",
        reason: "mongodb_unconfigured",
      });
    }

    const now = new Date();
    const shopsCol = db.collection("shops");
    const productsCol = db.collection("products");

    // Ensure the shop exists and mark it as real-time bot-connected
    const shopDoc = await shopsCol.findOneAndUpdate(
      { telegramHandle: channel },
      {
        $set: {
          name: post.chat.title?.trim() || `@${channel}`,
          syncMode: "bot",
          botConnected: true,
          lastSyncedAt: now,
          lastSuccessAt: now,
          healthStatus: "healthy",
          consecutiveFailures: 0,
          backoffUntil: null,
          updatedAt: now,
        },
        $setOnInsert: {
          slug: channel,
          telegramHandle: channel,
          bio: null,
          phone: null,
          location: null,
          lastMessageId: messageId,
          claimed: true,
          featured: false,
          isActive: true,
          createdAt: now,
        },
      },
      { upsert: true, returnDocument: "after" }
    );

    const status: ListingStatus = SOLD_REGEX.test(rawCaption) ? "sold" : "available";
    const parsedPrice = parsePriceETB(rawCaption);
    const contentHash = computeContentHash(rawCaption, photoCount);

    // Real-time edit handling (SOLD flip or price drop in <2 seconds!)
    if (isEdit) {
      const existing = await productsCol.findOne({ channel, messageId });
      if (existing) {
        const updateSet: Record<string, unknown> = {
          rawCaption,
          contentHash,
          status,
          updatedAt: now,
        };
        const updateOps: Record<string, unknown> = { $set: updateSet };

        if (
          parsedPrice !== null &&
          typeof existing.priceETB === "number" &&
          parsedPrice !== existing.priceETB
        ) {
          updateSet.priceETB = parsedPrice;
          updateOps.$push = {
            priceHistory: { priceETB: parsedPrice, recordedAt: now },
          };
        }

        await productsCol.updateOne({ channel, messageId }, updateOps);
        invalidateCatalogCache();
        return NextResponse.json({
          ok: true,
          action: "updated",
          channel,
          messageId,
          status,
        });
      }
    }

    // Ignore non-product chatter posts on new channel_post
    if (!rawCaption || !PRODUCT_MARKER_REGEX.test(rawCaption)) {
      return NextResponse.json({
        ok: true,
        action: "ignored",
        reason: "not_product_candidate",
      });
    }

    const { category, subCategory } = parseCategory(rawCaption);
    const title = buildTitle(rawCaption, category, messageId);
    const postedAt = post.date ? new Date(post.date * 1000) : now;

    await productsCol.updateOne(
      { channel, messageId },
      {
        $set: {
          shopId: shopDoc?._id ?? null,
          channel,
          messageId,
          postUrl: `https://t.me/${channel}/${messageId}`,
          rawCaption,
          contentHash,
          postedAt,
          source: "telegram_bot",
          telegramFileId: largestPhoto?.file_id ?? null,
          mediaGroupId: post.media_group_id ?? null,
          aiExtracted: false,
          extractionMethod: "fast-path",
          isProduct: true,
          title,
          category,
          subCategory,
          size: parseSize(rawCaption),
          condition: parseCondition(rawCaption),
          priceETB: parsedPrice,
          currency: "ETB",
          phone: parsePhone(rawCaption),
          location: detectEthiopianCity(rawCaption),
          status,
          updatedAt: now,
        },
        $setOnInsert: {
          viewsRaw: null,
          images: [],
          sourcePhotoCount: photoCount,
          brand: null,
          color: null,
          soldReports: 0,
          priceHistory:
            parsedPrice !== null
              ? [{ priceETB: parsedPrice, recordedAt: now }]
              : [],
          createdAt: now,
        },
      },
      { upsert: true }
    );

    invalidateCatalogCache();
    return NextResponse.json({
      ok: true,
      action: "upserted",
      channel,
      messageId,
      category,
      status,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Webhook processing error";
    console.error("[telegram-webhook] Error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
