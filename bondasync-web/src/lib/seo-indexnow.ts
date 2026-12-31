import { CATEGORY_META } from "@/components/categories";
import { ETHIOPIAN_CITIES } from "./cities";
import type { CatalogItem, Category, ShopSummary } from "./listings";

export const DEFAULT_INDEXNOW_KEY = "hulutera8f4c2a9b6e1d7f3a5c8b2e4d";

export function getIndexNowKey(): string {
  return process.env.INDEXNOW_KEY?.trim() || DEFAULT_INDEXNOW_KEY;
}

export function getSeoBaseUrl(): string {
  const raw = (
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://www.hulutera.com"
  ).replace(/\/+$/, "");
  // Vercel apex hulutera.com 308-redirects to www.hulutera.com — normalize so IndexNow & RSS use the 200 OK canonical host
  if (raw === "https://hulutera.com") {
    return "https://www.hulutera.com";
  }
  return raw;
}

export function escapeXml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Collects up to `maxUrls` highest-value canonical URLs for instant IndexNow submission.
 */
export function collectPrioritySeoUrls(
  baseUrl: string,
  shops: ShopSummary[],
  items: CatalogItem[],
  maxUrls = 200
): string[] {
  const origin = baseUrl.replace(/\/+$/, "");
  const urls: string[] = [
    `${origin}/`,
    `${origin}/trending`,
    `${origin}/shops`,
    `${origin}/submit`,
    `${origin}/feed.xml`,
    ...ETHIOPIAN_CITIES.map((c) => `${origin}/city/${c.slug}`),
    ...(Object.keys(CATEGORY_META) as Category[])
      .filter((c) => c !== "other")
      .map((cat) => `${origin}/c/${cat}`),
  ];

  const sortedShops = [...shops]
    .sort((a, b) => Number(b.featured) - Number(a.featured) || b.availableCount - a.availableCount)
    .slice(0, 50);
  for (const shop of sortedShops) {
    urls.push(`${origin}/s/${encodeURIComponent(shop.channel)}`);
  }

  const sortedItems = items
    .filter((i) => i.status === "available" && i.images.length > 0)
    .slice(0, 120);
  for (const item of sortedItems) {
    urls.push(`${origin}/p/${encodeURIComponent(item.channel)}/${item.messageId}`);
  }

  return Array.from(new Set(urls)).slice(0, Math.max(1, maxUrls));
}

/**
 * Generates a valid RSS 2.0 discovery feed for Google, Bing, Telegram auto-posters & aggregators.
 */
export function buildRssFeedXml(
  items: CatalogItem[],
  baseUrl = getSeoBaseUrl(),
  maxItems = 60
): string {
  const origin = baseUrl.replace(/\/+$/, "");
  const visualItems = items
    .filter(
      (i) =>
        i.status === "available" &&
        i.images.length > 0 &&
        i.postType !== "job" &&
        i.postType !== "opportunity"
    )
    .slice(0, maxItems);

  const nowRfc = new Date().toUTCString();
  const itemNodes = visualItems
    .map((item) => {
      const link = `${origin}/p/${encodeURIComponent(item.channel)}/${item.messageId}`;
      const priceText =
        typeof item.priceETB === "number"
          ? `${item.priceETB.toLocaleString("en-US")} ETB`
          : "Price on request";
      const pubDate = item.postedAt
        ? new Date(item.postedAt).toUTCString()
        : nowRfc;
      const summaryParts = [
        priceText,
        item.location ? `Location: ${item.location}` : null,
        `Shop: @${item.channel}`,
        item.rawCaption ? item.rawCaption.slice(0, 220) : null,
      ].filter(Boolean);
      const image = item.images[0];
      const enclosure = image
        ? `\n      <enclosure url="${escapeXml(image)}" type="image/webp" length="0" />`
        : "";

      return `    <item>
      <title>${escapeXml(`${item.title} — ${priceText}`)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${escapeXml(pubDate)}</pubDate>
      <category>${escapeXml(item.category)}</category>
      <description>${escapeXml(summaryParts.join(" · "))}</description>${enclosure}
    </item>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>HuluTera (ሁሉ ተራ) — Live Ethiopian Telegram Marketplace</title>
    <link>${escapeXml(origin)}/</link>
    <atom:link href="${escapeXml(origin)}/feed.xml" rel="self" type="application/rss+xml" />
    <description>Fresh phones, electronics, fashion, cars, furniture, and verified deals synced live from Ethiopian Telegram shops across Addis Ababa, Hawassa, Bahir Dar, Adama, Dire Dawa &amp; more.</description>
    <language>en-et</language>
    <lastBuildDate>${escapeXml(nowRfc)}</lastBuildDate>
${itemNodes}
  </channel>
</rss>`;
}

export interface IndexNowResult {
  ok: boolean;
  status: number;
  submittedCount: number;
  host: string;
  keyLocation: string;
  error?: string;
}

/**
 * Pings the official IndexNow endpoint (syndicates immediately to Bing, Yandex, DuckDuckGo, Seznam & Naver).
 */
export async function submitIndexNowBatch(
  urls: string[],
  baseUrl = getSeoBaseUrl()
): Promise<IndexNowResult> {
  const origin = baseUrl.replace(/\/+$/, "");
  const parsedOrigin = new URL(origin);
  const host = parsedOrigin.host;
  const key = getIndexNowKey();
  const keyLocation = `${origin}/${key}.txt`;

  const cleanUrls = urls
    .map((u) => u.trim())
    .filter((u) => {
      try {
        const parsed = new URL(u);
        return parsed.protocol === "https:" && parsed.host === host;
      } catch {
        return false;
      }
    })
    .slice(0, 10000);

  if (cleanUrls.length === 0) {
    return {
      ok: false,
      status: 400,
      submittedCount: 0,
      host,
      keyLocation,
      error: `No valid URLs matching host ${host}.`,
    };
  }

  try {
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host,
        key,
        keyLocation,
        urlList: cleanUrls,
      }),
    });

    const ok = res.status === 200 || res.status === 202;
    const text = ok ? "" : await res.text().catch(() => "");
    return {
      ok,
      status: res.status,
      submittedCount: cleanUrls.length,
      host,
      keyLocation,
      error: ok ? undefined : text.slice(0, 200) || `IndexNow returned HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 500,
      submittedCount: 0,
      host,
      keyLocation,
      error: err instanceof Error ? err.message : "Network error calling IndexNow",
    };
  }
}
