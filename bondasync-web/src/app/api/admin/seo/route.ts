import { NextResponse } from "next/server";
import { CATEGORY_META } from "@/components/categories";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { ETHIOPIAN_CITIES } from "@/lib/cities";
import { loadCatalog, type Category } from "@/lib/listings";
import { getMongoDb } from "@/lib/mongo";
import {
  collectPrioritySeoUrls,
  getIndexNowKey,
  getSeoBaseUrl,
  submitIndexNowBatch,
} from "@/lib/seo-indexnow";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const baseUrl = getSeoBaseUrl();
  const key = getIndexNowKey();
  const [{ shops, items }, db] = await Promise.all([
    loadCatalog(),
    getMongoDb().catch(() => null),
  ]);

  const categoryCount = (Object.keys(CATEGORY_META) as Category[]).filter(
    (c) => c !== "other"
  ).length;
  const indexedProducts = Math.min(items.length, 1000);
  const totalIndexable =
    5 + ETHIOPIAN_CITIES.length + categoryCount + shops.length + indexedProducts;

  let recentPings: Array<{
    id: string;
    mode: string;
    submittedCount: number;
    status: number;
    ok: boolean;
    error: string | null;
    createdAt: string | null;
  }> = [];

  if (db) {
    const docs = await db
      .collection("seo_submissions")
      .find({})
      .sort({ createdAt: -1 })
      .limit(12)
      .toArray();
    recentPings = docs.map((d) => ({
      id: String(d._id),
      mode: String(d.mode ?? "priority_batch"),
      submittedCount: Number(d.submittedCount ?? 0),
      status: Number(d.status ?? 0),
      ok: Boolean(d.ok),
      error: typeof d.error === "string" ? d.error : null,
      createdAt: d.createdAt ? new Date(d.createdAt as string | Date).toISOString() : null,
    }));
  }

  return NextResponse.json({
    ok: true,
    siteUrl: baseUrl,
    sitemapUrl: `${baseUrl}/sitemap.xml`,
    robotsUrl: `${baseUrl}/robots.txt`,
    feedUrl: `${baseUrl}/feed.xml`,
    indexNowKeyLocation: `${baseUrl}/${key}.txt`,
    googleVerificationMetaSet: Boolean(
      process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim()
    ),
    bingVerificationMetaSet: Boolean(
      process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION?.trim()
    ),
    counts: {
      staticPages: 5,
      cities: ETHIOPIAN_CITIES.length,
      categories: categoryCount,
      shops: shops.length,
      products: indexedProducts,
      totalIndexable,
    },
    recentPings,
  });
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }

  const baseUrl = getSeoBaseUrl();
  const mode = body.mode === "custom" ? "custom" : "priority_batch";
  let urls: string[] = [];

  if (mode === "custom" && Array.isArray(body.urls)) {
    urls = body.urls
      .filter((u): u is string => typeof u === "string" && u.trim().length > 0)
      .map((u) => {
        const trimmed = u.trim();
        return trimmed.startsWith("/") ? `${baseUrl}${trimmed}` : trimmed;
      });
  } else {
    const { shops, items } = await loadCatalog();
    const limit =
      typeof body.maxUrls === "number"
        ? Math.max(10, Math.min(500, Math.trunc(body.maxUrls)))
        : 200;
    urls = collectPrioritySeoUrls(baseUrl, shops, items, limit);
  }

  const result = await submitIndexNowBatch(urls, baseUrl);
  const db = await getMongoDb().catch(() => null);
  if (db) {
    await db
      .collection("seo_submissions")
      .insertOne({
        mode,
        host: result.host,
        submittedCount: result.submittedCount,
        status: result.status,
        ok: result.ok,
        error: result.error ?? null,
        createdAt: new Date(),
      })
      .catch(() => undefined);
  }

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error || `IndexNow returned HTTP ${result.status}`, ...result },
      { status: 502 }
    );
  }

  return NextResponse.json({ ...result, mode });
}
