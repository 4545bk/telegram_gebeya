import { NextResponse } from "next/server";
import { recordSearchDemand } from "@/lib/analytics";
import { searchCatalog, type SortMode } from "@/lib/search";

export const dynamic = "force-dynamic";

const ALLOWED_SORTS = new Set<SortMode>([
  "relevance",
  "newest",
  "price_asc",
  "price_desc",
  "popular",
]);

function parseOptionalNumber(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const num = Number(raw);
  return Number.isFinite(num) ? num : undefined;
}

export async function GET(request: Request) {
  const startedAt = Date.now();
  try {
    const { searchParams } = new URL(request.url);
    const rawSort = searchParams.get("sort");
    const sort =
      rawSort && ALLOWED_SORTS.has(rawSort as SortMode)
        ? (rawSort as SortMode)
        : undefined;

    const rawQuery = searchParams.get("q") ?? undefined;
    const parsedPage = parseOptionalNumber(searchParams.get("page"));

    const result = await searchCatalog({
      q: rawQuery,
      sector: searchParams.get("sector") ?? undefined,
      mode: searchParams.get("mode") ?? undefined,
      category: searchParams.get("category") ?? undefined,
      shop: searchParams.get("shop") ?? undefined,
      size: searchParams.get("size") ?? undefined,
      location: searchParams.get("location") ?? undefined,
      city: searchParams.get("city") ?? undefined,
      strictCity:
        searchParams.get("strictCity") === "1" ||
        searchParams.get("strictCity") === "true",
      minPrice: parseOptionalNumber(searchParams.get("minPrice")),
      maxPrice: parseOptionalNumber(searchParams.get("maxPrice")),
      availableOnly:
        searchParams.get("available") === "1" ||
        searchParams.get("availableOnly") === "true",
      sort,
      page: parsedPage,
      cursor: parseOptionalNumber(searchParams.get("cursor")),
      limit: parseOptionalNumber(searchParams.get("limit")),
    });

    if (rawQuery && (!parsedPage || parsedPage === 1)) {
      void recordSearchDemand({ query: rawQuery, resultCount: result.total });
    }

    const elapsedMs = Date.now() - startedAt;
    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
        "X-Response-Time-Ms": String(elapsedMs),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Search failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
