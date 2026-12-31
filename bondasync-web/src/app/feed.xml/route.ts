import { loadCatalog } from "@/lib/listings";
import { buildRssFeedXml, getSeoBaseUrl } from "@/lib/seo-indexnow";

export const dynamic = "force-dynamic";

export async function GET() {
  const { items } = await loadCatalog();
  const xml = buildRssFeedXml(items, getSeoBaseUrl(), 60);

  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600",
    },
  });
}
