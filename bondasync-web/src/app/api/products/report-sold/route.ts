import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { reportProductSold } from "@/lib/store-actions";

export async function POST(request: Request) {
  const limit = checkRateLimit(request, {
    namespace: "report-sold",
    limit: 15,
    windowMs: 5 * 60 * 1000,
  });
  if (!limit.allowed) {
    return rateLimitedResponse(limit.retryAfterSeconds);
  }

  try {
    const body = (await request.json()) as {
      channel?: unknown;
      messageId?: unknown;
    };

    const channel = typeof body.channel === "string" ? body.channel.trim().toLowerCase() : "";
    const messageId =
      typeof body.messageId === "number"
        ? body.messageId
        : Number.parseInt(String(body.messageId ?? ""), 10);

    if (!channel || !Number.isFinite(messageId) || messageId <= 0) {
      return NextResponse.json(
        { error: "Valid channel and numeric messageId are required." },
        { status: 400 }
      );
    }

    const result = await reportProductSold(channel, messageId);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to report sold";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
