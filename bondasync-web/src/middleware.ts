import { NextResponse, type NextRequest } from "next/server";

const FILTER_PARAMS = [
  "q",
  "sector",
  "category",
  "shop",
  "size",
  "location",
  "city",
  "strictCity",
  "minPrice",
  "maxPrice",
  "page",
  "available",
  "availableOnly",
  "sort",
  "mode",
  "filters",
];

/**
 * Serves clean landing-page visits (including ?utm_source=tiktok campaign links)
 * from Vercel & Cloudflare Edge CDN for 60s (stale-while-revalidate 5m) so viral
 * traffic spikes open in ~150ms without waking Node or MongoDB.
 */
export function middleware(request: NextRequest) {
  const res = NextResponse.next();
  const sp = request.nextUrl.searchParams;
  const hasFilter = FILTER_PARAMS.some((k) => {
    const v = sp.get(k);
    return v !== null && v.trim() !== "";
  });

  if (!hasFilter) {
    res.headers.set(
      "CDN-Cache-Control",
      "public, s-maxage=60, stale-while-revalidate=300"
    );
    res.headers.set(
      "Vercel-CDN-Cache-Control",
      "public, s-maxage=60, stale-while-revalidate=300"
    );
  }
  return res;
}

export const config = {
  matcher: ["/"],
};
