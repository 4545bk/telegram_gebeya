import { NextResponse } from "next/server";
import {
  ANALYTICS_EVENT_TYPES,
  recordAnalyticsEvent,
  type AnalyticsEventType,
} from "@/lib/analytics";
import { checkRateLimit, rateLimitedResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const VALID_TYPE_SET = new Set<string>(ANALYTICS_EVENT_TYPES);
const HANDLE_REGEX = /^[a-z0-9_]{3,64}$/i;

export async function POST(request: Request) {
  const limit = checkRateLimit(request, {
    namespace: "analytics-events",
    limit: 120,
    windowMs: 60 * 1000,
  });
  if (!limit.allowed) {
    return rateLimitedResponse(limit.retryAfterSeconds);
  }

  try {
    const body = (await request.json().catch(() => null)) as {
      type?: unknown;
      channel?: unknown;
      messageId?: unknown;
      utmSource?: unknown;
      utmMedium?: unknown;
      utmCampaign?: unknown;
    } | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const type = typeof body.type === "string" ? body.type.trim() : "";
    const channel =
      typeof body.channel === "string"
        ? body.channel.trim().replace(/^@+/, "").toLowerCase()
        : "";
    const rawMsgId =
      typeof body.messageId === "number"
        ? body.messageId
        : typeof body.messageId === "string" && body.messageId.trim()
          ? Number.parseInt(body.messageId, 10)
          : null;

    if (!VALID_TYPE_SET.has(type)) {
      return NextResponse.json({ error: "Unsupported event type" }, { status: 400 });
    }
    if (!HANDLE_REGEX.test(channel)) {
      return NextResponse.json({ error: "Invalid channel handle" }, { status: 400 });
    }

    const messageId =
      rawMsgId !== null && Number.isInteger(rawMsgId) && rawMsgId > 0
        ? rawMsgId
        : null;

    const cfCountry = (request.headers.get("cf-ipcountry") || "").trim().toUpperCase();
    const country =
      (cfCountry && cfCountry !== "XX" && cfCountry !== "T1" ? cfCountry : null) ||
      request.headers.get("x-vercel-ip-country");
    const rawCity =
      request.headers.get("cf-ipcity") || request.headers.get("x-vercel-ip-city");
    let city: string | null = null;
    if (rawCity) {
      try {
        city = decodeURIComponent(rawCity);
      } catch {
        city = rawCity;
      }
    }

    const result = await recordAnalyticsEvent({
      type: type as AnalyticsEventType,
      channel,
      messageId,
      country,
      city,
      utmSource: typeof body.utmSource === "string" ? body.utmSource : null,
      utmMedium: typeof body.utmMedium === "string" ? body.utmMedium : null,
      utmCampaign: typeof body.utmCampaign === "string" ? body.utmCampaign : null,
    });

    return NextResponse.json(result, { status: 202 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to record event";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
