import { NextResponse } from "next/server";
import { getSearchSuggestions } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") ?? "";
    const shop = searchParams.get("shop") ?? undefined;

    const suggestions = await getSearchSuggestions(q, shop);
    return NextResponse.json(
      { suggestions },
      {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
        },
      }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Suggestions failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
