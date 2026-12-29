import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { removeShopStorefront } from "@/lib/store-actions";

interface RouteContext {
  params: Promise<{ shop: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  const limit = checkRateLimit(request, {
    namespace: "shop-remove",
    limit: 5,
    windowMs: 15 * 60 * 1000,
  });
  if (!limit.allowed) {
    return rateLimitedResponse(limit.retryAfterSeconds);
  }

  try {
    const { shop } = await context.params;
    const channel = decodeURIComponent(shop).trim().toLowerCase();

    if (!channel) {
      return NextResponse.json({ error: "Invalid shop handle." }, { status: 400 });
    }

    const result = await removeShopStorefront(channel);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to remove store";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
