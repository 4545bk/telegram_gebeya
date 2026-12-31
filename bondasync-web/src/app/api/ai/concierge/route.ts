import { NextResponse } from "next/server";
import { runGebeyaConcierge } from "@/lib/concierge";
import { checkRateLimit, rateLimitedResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const limit = checkRateLimit(request, {
    namespace: "ai-concierge",
    limit: 25,
    windowMs: 5 * 60 * 1000,
  });
  if (!limit.allowed) {
    return rateLimitedResponse(limit.retryAfterSeconds);
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      prompt?: unknown;
      locale?: unknown;
      city?: unknown;
    };
    const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 200) : "";
    const locale = body.locale === "am" ? "am" : "en";
    const city = typeof body.city === "string" ? body.city.trim().slice(0, 40) : null;

    if (prompt.length < 2) {
      return NextResponse.json(
        { error: "Ask a short question like 'phones in Bole under 70k' or 'full-time jobs'." },
        { status: 400 }
      );
    }

    const result = await runGebeyaConcierge(prompt, locale, city);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Concierge search failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
