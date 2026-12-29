import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { requestShopClaim } from "@/lib/store-actions";

interface RouteContext {
  params: Promise<{ shop: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  const limit = checkRateLimit(request, {
    namespace: "shop-claim",
    limit: 5,
    windowMs: 15 * 60 * 1000,
  });
  if (!limit.allowed) {
    return rateLimitedResponse(limit.retryAfterSeconds);
  }

  try {
    const { shop } = await context.params;
    const channel = decodeURIComponent(shop).trim().toLowerCase();
    const body = (await request.json().catch(() => ({}))) as { contact?: unknown };
    const contact = typeof body.contact === "string" ? body.contact.trim() : "";

    if (!channel) {
      return NextResponse.json({ error: "Invalid shop handle." }, { status: 400 });
    }
    if (contact.length < 3) {
      return NextResponse.json(
        { error: "Please enter your Telegram @username or Ethiopian phone number." },
        { status: 400 }
      );
    }

    const result = await requestShopClaim(channel, contact);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to record claim request";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
