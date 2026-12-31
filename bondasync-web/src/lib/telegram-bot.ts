import {
  decodeAlertStartPayload,
  encodeAlertStartPayload,
} from "./alert-deeplink";
import { invalidateCatalogCache } from "./listings";
import { createMerchantMagicToken } from "./merchant-auth";
import { getMongoDb } from "./mongo";
import { searchCatalog } from "./search";

export { decodeAlertStartPayload, encodeAlertStartPayload };

export interface TelegramInlineQuery {
  id: string;
  from?: { id: number; username?: string; first_name?: string };
  query: string;
  offset?: string;
}

export interface TelegramBotMessage {
  message_id: number;
  from?: { id: number; username?: string; first_name?: string };
  chat: { id: number; type: string };
  text?: string;
}

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
  "https://hulutera.com"
).replace(/\/+$/, "");

function getBotToken(): string | null {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  return token && token.includes(":") ? token : null;
}

export async function callTelegramApi<T = unknown>(
  method: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; result?: T; skipped?: boolean; error?: string }> {
  const token = getBotToken();
  if (!token) {
    return { ok: false, skipped: true, error: "TELEGRAM_BOT_TOKEN not configured" };
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      result?: T;
      description?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.description ?? `HTTP ${res.status}` };
    }
    return { ok: true, result: data.result };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Telegram API network error",
    };
  }
}

export function parseAlertCommand(
  rawText: string
): { keyword: string; maxPriceETB: number | null } | null {
  const stripped = rawText.replace(/^\/alert(?:@\w+)?\s*/i, "").trim();
  if (!stripped) return null;

  const tokens = stripped.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return null;

  let maxPriceETB: number | null = null;
  const last = tokens[tokens.length - 1] ?? "";
  const cleanedLast = last.replace(/,/g, "").replace(/(?:etb|birr|br|ብር)$/i, "");
  if (tokens.length >= 2 && /^\d{3,7}$/.test(cleanedLast)) {
    const parsed = Number.parseInt(cleanedLast, 10);
    if (Number.isFinite(parsed) && parsed >= 100 && parsed <= 50_000_000) {
      maxPriceETB = parsed;
      tokens.pop();
    }
  }

  const keyword = tokens.join(" ").trim().slice(0, 64);
  if (keyword.length < 2) return null;
  return { keyword, maxPriceETB };
}

function formatPriceText(priceETB: number | null): string {
  return typeof priceETB === "number"
    ? `${priceETB.toLocaleString("en-US")} ETB`
    : "Price on request";
}

export async function handleInlineQuery(
  inlineQuery: TelegramInlineQuery
): Promise<{ ok: true; resultsCount: number }> {
  const query = inlineQuery.query.trim();
  const search = await searchCatalog({
    q: query || undefined,
    availableOnly: true,
    sort: query ? "relevance" : "newest",
    limit: 10,
  });

  const results = search.items.map((item) => {
    const productUrl = `${SITE_URL}/p/${encodeURIComponent(item.channel)}/${item.messageId}`;
    const priceText = formatPriceText(item.priceETB);
    const descParts = [
      priceText,
      item.size ? `Size ${item.size}` : null,
      item.location ? item.location : null,
      `@${item.channel}`,
    ].filter(Boolean);

    return {
      type: "article",
      id: item.id.slice(0, 64),
      title: item.title,
      description: descParts.join(" · "),
      ...(item.images[0] ? { thumbnail_url: item.images[0] } : {}),
      input_message_content: {
        message_text: [
          `🛍️ ${item.title}`,
          `💰 ${priceText}${item.size ? ` · ${item.size}` : ""}${item.location ? ` · ${item.location}` : ""}`,
          `🏪 Shop: @${item.channel}`,
          `🔗 ${productUrl}`,
        ].join("\n"),
      },
      reply_markup: {
        inline_keyboard: [
          [
            { text: "View on HuluTera", url: productUrl },
            { text: "Open Seller Post", url: item.postUrl },
          ],
        ],
      },
    };
  });

  await callTelegramApi("answerInlineQuery", {
    inline_query_id: inlineQuery.id,
    results,
    cache_time: 30,
    is_personal: false,
  });

  return { ok: true, resultsCount: results.length };
}

export async function handleBotMessage(
  message: TelegramBotMessage
): Promise<{ ok: true; command: string }> {
  const text = (message.text ?? "").trim();
  const chatId = message.chat.id;
  if (!text) return { ok: true, command: "empty" };

  // /start <deep-link> or /help
  if (/^\/(?:start|help)\b/i.test(text)) {
    const startArg = text.replace(/^\/(?:start|help)(?:@\w+)?\s*/i, "").trim();
    const deepAlert = startArg ? decodeAlertStartPayload(startArg) : null;

    if (deepAlert) {
      const db = await getMongoDb();
      if (db) {
        const alertsCol = db.collection("buyer_alerts");
        const existingCount = await alertsCol.countDocuments({
          chatId,
          active: true,
        });
        if (existingCount < 10) {
          const now = new Date();
          await alertsCol.updateOne(
            { chatId, keywordLower: deepAlert.keyword.toLowerCase() },
            {
              $set: {
                chatId,
                username: message.from?.username ?? null,
                keyword: deepAlert.keyword,
                keywordLower: deepAlert.keyword.toLowerCase(),
                maxPriceETB: deepAlert.maxPriceETB,
                active: true,
                updatedAt: now,
              },
              $setOnInsert: { createdAt: now },
            },
            { upsert: true }
          );
          const budgetText = deepAlert.maxPriceETB
            ? ` under ${deepAlert.maxPriceETB.toLocaleString("en-US")} ETB`
            : "";
          await callTelegramApi("sendMessage", {
            chat_id: chatId,
            text: `✅ Instant alert activated!\nWe will message you on Telegram the moment a new "${deepAlert.keyword}"${budgetText} drops on HuluTera.\n\nSend /alerts anytime to view or clear your alerts.`,
            reply_markup: {
              inline_keyboard: [[{ text: "Continue browsing HuluTera", url: SITE_URL }]],
            },
          });
          return { ok: true, command: "start_alert_created" };
        }
      }
    }

    const reply = [
      "🇪🇹 Welcome to HuluTera (ሁሉ ተራ)!",
      "የኢትዮጵያ ቴሌግራም ሱቆች በአንድ ፍለጋ።",
      "",
      "Commands:",
      "• /search <item> — Search live Ethiopian Telegram shops (e.g. /search iphone bole)",
      "• /alert <keyword> [maxETB] — Get notified when matching items drop (e.g. /alert iphone 75000)",
      "• /alerts — View or clear your active alerts (/alerts clear)",
      "• /verify @yourchannel — 1-tap merchant verification (add this bot as channel admin first)",
      "• /login @yourchannel — Get a 1-tap magic login link to your /merchant dashboard",
      "",
      "Tip: Type our @bot username in ANY chat to search products inline!",
    ].join("\n");

    await callTelegramApi("sendMessage", {
      chat_id: chatId,
      text: reply,
      reply_markup: {
        inline_keyboard: [[{ text: "Open HuluTera", url: SITE_URL }]],
      },
    });
    return { ok: true, command: "start" };
  }

  // /search <query>
  if (/^\/search\b/i.test(text)) {
    const q = text.replace(/^\/search(?:@\w+)?\s*/i, "").trim();
    if (!q) {
      await callTelegramApi("sendMessage", {
        chat_id: chatId,
        text: "Usage: /search <item> (example: /search iphone 13 or /search ጫማ)",
      });
      return { ok: true, command: "search_help" };
    }

    const search = await searchCatalog({
      q,
      availableOnly: true,
      sort: "relevance",
      limit: 5,
    });

    if (search.items.length === 0) {
      await callTelegramApi("sendMessage", {
        chat_id: chatId,
        text: `No available listings found for "${q}". Set an alert with:\n/alert ${q}`,
      });
      return { ok: true, command: "search_empty" };
    }

    const lines = search.items.map((item, idx) => {
      const url = `${SITE_URL}/p/${encodeURIComponent(item.channel)}/${item.messageId}`;
      return `${idx + 1}. ${item.title} — ${formatPriceText(item.priceETB)} (@${item.channel})\n${url}`;
    });

    await callTelegramApi("sendMessage", {
      chat_id: chatId,
      text: `Top matches for "${q}" (${search.total} total):\n\n${lines.join("\n\n")}`,
      disable_web_page_preview: true,
    });
    return { ok: true, command: "search" };
  }

  // /alert <keyword> [maxPriceETB]
  if (/^\/alert\b/i.test(text)) {
    const parsed = parseAlertCommand(text);
    if (!parsed) {
      await callTelegramApi("sendMessage", {
        chat_id: chatId,
        text: "Usage: /alert <keyword> [maxPriceETB]\nExamples:\n• /alert iphone 75000\n• /alert ጫማ 4000\n• /alert sofa",
      });
      return { ok: true, command: "alert_help" };
    }

    const db = await getMongoDb();
    if (!db) {
      await callTelegramApi("sendMessage", {
        chat_id: chatId,
        text: "Alerts storage is temporarily unavailable. Please try again later.",
      });
      return { ok: true, command: "alert_no_db" };
    }

    const alertsCol = db.collection("buyer_alerts");
    const existingCount = await alertsCol.countDocuments({
      chatId,
      active: true,
    });
    if (existingCount >= 10) {
      await callTelegramApi("sendMessage", {
        chat_id: chatId,
        text: "You already have 10 active alerts. Send /alerts clear to reset them.",
      });
      return { ok: true, command: "alert_limit" };
    }

    const now = new Date();
    await alertsCol.updateOne(
      { chatId, keywordLower: parsed.keyword.toLowerCase() },
      {
        $set: {
          chatId,
          username: message.from?.username ?? null,
          keyword: parsed.keyword,
          keywordLower: parsed.keyword.toLowerCase(),
          maxPriceETB: parsed.maxPriceETB,
          active: true,
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true }
    );

    const budgetText = parsed.maxPriceETB
      ? ` under ${parsed.maxPriceETB.toLocaleString("en-US")} ETB`
      : "";
    await callTelegramApi("sendMessage", {
      chat_id: chatId,
      text: `✅ Alert saved! We will notify you on Telegram when a new "${parsed.keyword}"${budgetText} drops on HuluTera.`,
    });
    return { ok: true, command: "alert_created" };
  }

  // /alerts [clear]
  if (/^\/alerts\b/i.test(text)) {
    const db = await getMongoDb();
    if (!db) return { ok: true, command: "alerts_no_db" };
    const alertsCol = db.collection<{
      chatId: number;
      keyword: string;
      maxPriceETB: number | null;
      active: boolean;
    }>("buyer_alerts");

    if (/clear/i.test(text)) {
      await alertsCol.updateMany(
        { chatId, active: true },
        { $set: { active: false, updatedAt: new Date() } }
      );
      await callTelegramApi("sendMessage", {
        chat_id: chatId,
        text: "🗑️ All your keyword alerts have been cleared.",
      });
      return { ok: true, command: "alerts_cleared" };
    }

    const active = await alertsCol.find({ chatId, active: true }).toArray();
    if (active.length === 0) {
      await callTelegramApi("sendMessage", {
        chat_id: chatId,
        text: "You have no active alerts yet. Create one with:\n/alert iphone 75000",
      });
      return { ok: true, command: "alerts_empty" };
    }

    const list = active
      .map(
        (a, i) =>
          `${i + 1}. "${a.keyword}"${a.maxPriceETB ? ` (≤ ${a.maxPriceETB.toLocaleString("en-US")} ETB)` : ""}`
      )
      .join("\n");
    await callTelegramApi("sendMessage", {
      chat_id: chatId,
      text: `🔔 Your active alerts:\n${list}\n\nSend /alerts clear to remove all.`,
    });
    return { ok: true, command: "alerts_list" };
  }

  // /verify @channel — 1-tap seller verification via Telegram getChatAdministrators
  if (/^\/verify\b/i.test(text)) {
    const rawHandle = text
      .replace(/^\/verify(?:@\w+)?\s*/i, "")
      .trim()
      .replace(/^https?:\/\/(?:www\.)?t\.me\//i, "")
      .replace(/^@+/, "")
      .split(/[/?#\s]/)[0]
      ?.toLowerCase();

    if (!rawHandle || !/^[a-z0-9_]{3,64}$/.test(rawHandle)) {
      await callTelegramApi("sendMessage", {
        chat_id: chatId,
        text: "Usage: /verify @yourchannel\nFirst add this bot as an admin of your public channel, then send /verify @yourchannel.",
      });
      return { ok: true, command: "verify_help" };
    }

    const userId = message.from?.id;
    if (!userId) return { ok: true, command: "verify_no_user" };

    const adminsRes = await callTelegramApi<
      Array<{ user?: { id: number }; status?: string }>
    >("getChatAdministrators", { chat_id: `@${rawHandle}` });

    if (!adminsRes.ok || !Array.isArray(adminsRes.result)) {
      await callTelegramApi("sendMessage", {
        chat_id: chatId,
        text: `Could not verify @${rawHandle} yet. Make sure our bot is added as an Admin on @${rawHandle} and try /verify @${rawHandle} again.`,
      });
      return { ok: true, command: "verify_failed" };
    }

    const isAdmin = adminsRes.result.some(
      (member) =>
        member.user?.id === userId &&
        (member.status === "creator" || member.status === "administrator")
    );

    if (!isAdmin) {
      await callTelegramApi("sendMessage", {
        chat_id: chatId,
        text: `Your Telegram account is not listed as an admin of @${rawHandle}. Please send /verify @${rawHandle} from the channel owner/admin account.`,
      });
      return { ok: true, command: "verify_not_admin" };
    }

    const db = await getMongoDb();
    if (db) {
      const now = new Date();
      await db.collection("shops").updateOne(
        { telegramHandle: rawHandle },
        {
          $set: {
            claimed: true,
            botConnected: true,
            syncMode: "bot",
            isActive: true,
            claimVerifiedAt: now,
            claimedByTelegramId: userId,
            claimContact: message.from?.username
              ? `@${message.from.username}`
              : String(userId),
            updatedAt: now,
          },
          $setOnInsert: {
            slug: rawHandle,
            telegramHandle: rawHandle,
            name: `@${rawHandle}`,
            bio: null,
            phone: null,
            location: null,
            lastMessageId: null,
            featured: false,
            createdAt: now,
          },
        },
        { upsert: true }
      );
      invalidateCatalogCache();
    }

    await callTelegramApi("sendMessage", {
      chat_id: chatId,
      text: [
        `✅ Verified! @${rawHandle} now has the gold Verified Merchant badge and Instant Bot Sync (<2s updates).`,
        "",
        `Share your storefront link: ${SITE_URL}/s/${rawHandle}`,
        `Private analytics pitch card: ${SITE_URL}/s/${rawHandle}/insights`,
      ].join("\n"),
    });
    return { ok: true, command: "verify_success" };
  }

  // /login @channel — Passwordless 1-tap Merchant OS magic link
  if (/^\/login\b/i.test(text)) {
    const rawHandle = text
      .replace(/^\/login(?:@\w+)?\s*/i, "")
      .trim()
      .replace(/^https?:\/\/(?:www\.)?t\.me\//i, "")
      .replace(/^@+/, "")
      .split(/[/?#\s]/)[0]
      ?.toLowerCase();

    if (!rawHandle || !/^[a-z0-9_]{3,64}$/.test(rawHandle)) {
      await callTelegramApi("sendMessage", {
        chat_id: chatId,
        text: "Usage: /login @yourchannel\nWe will verify you are an admin of @yourchannel and send a 1-tap login link.",
      });
      return { ok: true, command: "login_help" };
    }

    const userId = message.from?.id;
    if (!userId) return { ok: true, command: "login_no_user" };

    const adminsRes = await callTelegramApi<
      Array<{ user?: { id: number }; status?: string }>
    >("getChatAdministrators", { chat_id: `@${rawHandle}` });

    const isAdmin =
      adminsRes.ok &&
      Array.isArray(adminsRes.result) &&
      adminsRes.result.some(
        (m) =>
          m.user?.id === userId &&
          (m.status === "creator" || m.status === "administrator")
      );

    if (!isAdmin) {
      await callTelegramApi("sendMessage", {
        chat_id: chatId,
        text: `Could not confirm admin access on @${rawHandle}. Add this bot as an Admin on @${rawHandle} first, then send /login @${rawHandle}.`,
      });
      return { ok: true, command: "login_denied" };
    }

    const token = createMerchantMagicToken(rawHandle);
    if (!token) return { ok: true, command: "login_config_error" };
    const magicUrl = `${SITE_URL}/api/merchant/auth?token=${encodeURIComponent(token)}`;

    await callTelegramApi("sendMessage", {
      chat_id: chatId,
      text: `🔐 Your 15-minute Merchant OS login link for @${rawHandle} is ready. Tap below to edit your store, prices, and inventory:`,
      reply_markup: {
        inline_keyboard: [[{ text: `Open @${rawHandle} Merchant Portal`, url: magicUrl }]],
      },
    });
    return { ok: true, command: "login_sent" };
  }

  return { ok: true, command: "unhandled" };
}
