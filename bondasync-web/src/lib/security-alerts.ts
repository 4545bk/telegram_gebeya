import { getSeoBaseUrl } from "./seo-indexnow";
import { callTelegramApi } from "./telegram-bot";

export type SecurityAlertSeverity = "info" | "warning" | "critical";

export interface AdminTelegramAlertInput {
  severity: SecurityAlertSeverity;
  title: string;
  details: string[];
  actionUrl?: string;
  actionLabel?: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Extracts best-effort IP & Cloudflare/Vercel country for security logs (never throws).
 */
export function getRequestClientContext(request: Request): string {
  const cfIp = request.headers.get("cf-connecting-ip");
  const xff = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = cfIp || xff || "unknown";
  const country =
    request.headers.get("cf-ipcountry") ||
    request.headers.get("x-vercel-ip-country") ||
    "??";
  return `${ip} (${country})`;
}

/**
 * Sends a real-time HTML ops/security alert to the private TELEGRAM_ADMIN_CHAT_ID via @HuluTeraBot.
 * Safely no-ops if TELEGRAM_ADMIN_CHAT_ID or TELEGRAM_BOT_TOKEN is not configured.
 */
export async function sendAdminTelegramAlert(
  input: AdminTelegramAlertInput
): Promise<boolean> {
  const adminChatId = process.env.TELEGRAM_ADMIN_CHAT_ID?.trim();
  if (!adminChatId || !process.env.TELEGRAM_BOT_TOKEN?.trim()) {
    return false;
  }

  const badge =
    input.severity === "critical"
      ? "🚨"
      : input.severity === "warning"
        ? "⚠️"
        : "📣";
  const lines = [
    `${badge} <b>HuluTera Ops: ${escapeHtml(input.title)}</b>`,
    "",
    ...input.details.map((line) => `• ${escapeHtml(line)}`),
  ];

  const baseUrl = getSeoBaseUrl();
  const fullActionUrl =
    input.actionUrl && input.actionUrl.startsWith("/")
      ? `${baseUrl}${input.actionUrl}`
      : input.actionUrl;

  const replyMarkup =
    fullActionUrl && input.actionLabel
      ? {
          inline_keyboard: [[{ text: input.actionLabel, url: fullActionUrl }]],
        }
      : undefined;

  const res = await callTelegramApi("sendMessage", {
    chat_id: adminChatId,
    text: lines.join("\n"),
    parse_mode: "HTML",
    reply_markup: replyMarkup,
  }).catch(() => ({ ok: false }));

  return Boolean(res.ok);
}
