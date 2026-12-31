import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { callTelegramApi } from "@/lib/telegram-bot";

export const dynamic = "force-dynamic";

function resolveWebhookUrl(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const base = (
    configured && /^https:\/\//i.test(configured)
      ? configured
      : new URL(request.url).origin
  ).replace(/\/+$/, "");
  return `${base}/api/webhooks/telegram`;
}

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const botTokenConfigured = Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim());
  const secretConfigured = Boolean(process.env.TELEGRAM_WEBHOOK_SECRET?.trim());
  const expectedUrl = resolveWebhookUrl(request);

  if (!botTokenConfigured) {
    return NextResponse.json({
      ok: true,
      botTokenConfigured: false,
      secretConfigured,
      expectedUrl,
      currentUrl: null,
      pendingUpdateCount: 0,
      lastErrorMessage: null,
    });
  }

  const info = await callTelegramApi<{
    url?: string;
    pending_update_count?: number;
    last_error_message?: string;
  }>("getWebhookInfo", {});

  return NextResponse.json({
    ok: info.ok,
    botTokenConfigured,
    secretConfigured,
    expectedUrl,
    currentUrl: info.result?.url || null,
    pendingUpdateCount: info.result?.pending_update_count ?? 0,
    lastErrorMessage: info.result?.last_error_message ?? null,
    error: info.ok ? undefined : info.error,
  });
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const webhookUrl = resolveWebhookUrl(request);
  const secretToken = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();

  if (!process.env.TELEGRAM_BOT_TOKEN?.trim()) {
    return NextResponse.json(
      { error: "TELEGRAM_BOT_TOKEN is not configured in environment variables." },
      { status: 400 }
    );
  }

  const setRes = await callTelegramApi("setWebhook", {
    url: webhookUrl,
    ...(secretToken ? { secret_token: secretToken } : {}),
    allowed_updates: [
      "message",
      "edited_message",
      "channel_post",
      "edited_channel_post",
      "inline_query",
    ],
  });

  if (!setRes.ok) {
    return NextResponse.json(
      { error: setRes.error ?? "Failed to register Telegram webhook." },
      { status: 502 }
    );
  }

  // Register clean slash command menu in Telegram client
  await callTelegramApi("setMyCommands", {
    commands: [
      { command: "search", description: "Search live Ethiopian Telegram shops" },
      { command: "alert", description: "Set instant ETB price alert (/alert iphone 75000)" },
      { command: "alerts", description: "View or clear your active alerts" },
      { command: "verify", description: "1-tap merchant channel verification" },
      { command: "login", description: "Get a 15-min Merchant OS login link" },
      { command: "help", description: "Show HuluTera Bot commands" },
    ],
  });

  return NextResponse.json({
    ok: true,
    webhookUrl,
    secretApplied: Boolean(secretToken),
  });
}
