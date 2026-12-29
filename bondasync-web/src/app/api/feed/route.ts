import { NextResponse } from "next/server";
import { generateDiscoveryFeed, type FeedMode } from "@/lib/feed";
import type { TasteProfile } from "@/lib/taste";

export const dynamic = "force-dynamic";

const ALLOWED_MODES = new Set<FeedMode>(["for_you", "trending", "following"]);

function parseMode(raw: unknown): FeedMode {
  return typeof raw === "string" && ALLOWED_MODES.has(raw as FeedMode)
    ? (raw as FeedMode)
    : "for_you";
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const mode = parseMode(searchParams.get("mode") ?? "trending");
    const limit = Math.max(
      1,
      Math.min(24, Number.parseInt(searchParams.get("limit") ?? "12", 10) || 12)
    );
    const feed = await generateDiscoveryFeed(mode, null, limit);
    return NextResponse.json(feed, {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Feed failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      mode?: unknown;
      limit?: unknown;
      taste?: Partial<TasteProfile>;
    };
    const mode = parseMode(body.mode);
    const limit =
      typeof body.limit === "number" && Number.isFinite(body.limit)
        ? Math.max(1, Math.min(24, Math.floor(body.limit)))
        : 12;

    const feed = await generateDiscoveryFeed(mode, body.taste ?? null, limit);
    return NextResponse.json(feed);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Feed failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
