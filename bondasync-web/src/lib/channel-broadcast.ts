import { loadCatalog, type CatalogItem } from "./listings";
import { callTelegramApi } from "./telegram-bot";

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://hulutera.com"
).replace(/\/+$/, "");

function escapeTelegramHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Selects up to `maxCount` top visual deals / price drops from distinct Ethiopian shops
 * so daily channel broadcasts stay diverse, clean, and spam-free.
 */
export function selectDailyDigestDeals(
  items: CatalogItem[],
  maxCount = 3
): CatalogItem[] {
  const candidates = items
    .filter(
      (item) =>
        item.status === "available" &&
        item.images.length > 0 &&
        item.priceETB !== null &&
        item.postType !== "job" &&
        item.postType !== "opportunity" &&
        item.postType !== "education"
    )
    .sort((a, b) => {
      const dealA = Math.max(a.priceDropPercent ?? 0, a.dealPercentBelowMedian ?? 0);
      const dealB = Math.max(b.priceDropPercent ?? 0, b.dealPercentBelowMedian ?? 0);
      if (dealB !== dealA) return dealB - dealA;
      const tA = a.postedAt ? Date.parse(a.postedAt) : 0;
      const tB = b.postedAt ? Date.parse(b.postedAt) : 0;
      return tB - tA;
    });

  const picked: CatalogItem[] = [];
  const usedShops = new Set<string>();
  for (const item of candidates) {
    if (picked.length >= maxCount) break;
    if (usedShops.has(item.channel)) continue;
    usedShops.add(item.channel);
    picked.push(item);
  }
  return picked;
}

export function formatTelegramDealCaption(
  item: CatalogItem,
  siteUrl = SITE_URL
): { caption: string; productUrl: string; trackedUrl: string } {
  const productUrl = `${siteUrl}/p/${encodeURIComponent(item.channel)}/${item.messageId}`;
  const trackedUrl = `${productUrl}?utm_source=telegram&utm_medium=channel&utm_campaign=daily_deals`;
  const priceText =
    typeof item.priceETB === "number"
      ? `${item.priceETB.toLocaleString("en-US")} ETB`
      : "Price on request";
  const badge = item.priceDropPercent
    ? `📉 Price drop: -${item.priceDropPercent}%`
    : item.dealPercentBelowMedian
      ? `🔥 ${item.dealPercentBelowMedian}% below market`
      : "✨ Fresh Pick on HuluTera";

  const lines = [
    `<b>${badge}</b>`,
    "",
    `🛍️ <b>${escapeTelegramHtml(item.title)}</b>`,
    `💰 <b>${priceText}</b>${item.location ? ` · 📍 ${escapeTelegramHtml(item.location)}` : ""}`,
    `🏪 Shop: @${escapeTelegramHtml(item.channel)}`,
    "",
    `🔎 Compare prices across Ethiopia on <b>HuluTera (ሁሉ ተራ)</b>`,
  ];

  return { caption: lines.join("\n"), productUrl, trackedUrl };
}

export async function broadcastDailyDealsToChannel(params: {
  channelId?: string | null;
  maxItems?: number;
}): Promise<{
  ok: boolean;
  targetChannel: string | null;
  postedCount: number;
  error?: string;
}> {
  const rawTarget =
    params.channelId?.trim() ||
    process.env.TELEGRAM_DEALS_CHANNEL_ID?.trim() ||
    "";
  if (!rawTarget) {
    return {
      ok: false,
      targetChannel: null,
      postedCount: 0,
      error:
        "Enter your target public Telegram channel (e.g. @HuluTeraDeals) or set TELEGRAM_DEALS_CHANNEL_ID.",
    };
  }

  // Normalize @channel or numeric -100... chat ID
  const targetChannel = /^-?\d+$/.test(rawTarget)
    ? rawTarget
    : `@${rawTarget.replace(/^https?:\/\/(?:www\.)?t\.me\//i, "").replace(/^@+/, "").split(/[/?#\s]/)[0]}`;

  const { items } = await loadCatalog();
  const deals = selectDailyDigestDeals(items, Math.max(1, Math.min(5, params.maxItems ?? 3)));
  if (deals.length === 0) {
    return {
      ok: false,
      targetChannel,
      postedCount: 0,
      error: "No visual available deals found to broadcast right now.",
    };
  }

  let postedCount = 0;
  let lastError: string | undefined;

  for (const deal of deals) {
    const { caption, trackedUrl } = formatTelegramDealCaption(deal, SITE_URL);
    const replyMarkup = {
      inline_keyboard: [
        [
          { text: "View Deal on HuluTera", url: trackedUrl },
          {
            text: "Today's Deals",
            url: `${SITE_URL}/trending?utm_source=telegram&utm_medium=channel&utm_campaign=daily_deals`,
          },
        ],
      ],
    };

    const photo = deal.images[0];
    let res = photo
      ? await callTelegramApi("sendPhoto", {
          chat_id: targetChannel,
          photo,
          caption,
          parse_mode: "HTML",
          reply_markup: replyMarkup,
        })
      : { ok: false, error: "no_photo" };

    if (!res.ok) {
      res = await callTelegramApi("sendMessage", {
        chat_id: targetChannel,
        text: `${caption}\n\n${trackedUrl}`,
        parse_mode: "HTML",
        reply_markup: replyMarkup,
      });
    }

    if (res.ok) {
      postedCount += 1;
    } else {
      lastError = res.error;
    }
  }

  return {
    ok: postedCount > 0,
    targetChannel,
    postedCount,
    error: postedCount === 0 ? lastError ?? "Telegram API rejected broadcast. Ensure @HuluTeraBot is an admin of the target channel." : undefined,
  };
}
