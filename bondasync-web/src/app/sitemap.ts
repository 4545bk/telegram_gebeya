import type { MetadataRoute } from "next";
import { CATEGORY_META } from "@/components/categories";
import { ETHIOPIAN_CITIES } from "@/lib/cities";
import { loadCatalog, type Category } from "@/lib/listings";

export const dynamic = "force-dynamic";

function getBaseUrl(): string {
  const raw = (
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://www.hulutera.com"
  ).replace(/\/+$/, "");
  return raw === "https://hulutera.com" ? "https://www.hulutera.com" : raw;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getBaseUrl();
  const now = new Date();
  const entries: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 1,
    },
    {
      url: `${baseUrl}/trending`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/shops`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/submit`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.7,
    },
    ...ETHIOPIAN_CITIES.map((city) => ({
      url: `${baseUrl}/city/${city.slug}`,
      lastModified: now,
      changeFrequency: "daily" as const,
      priority: 0.85,
    })),
    ...(Object.keys(CATEGORY_META) as Category[])
      .filter((c) => c !== "other")
      .map((cat) => ({
        url: `${baseUrl}/c/${cat}`,
        lastModified: now,
        changeFrequency: "daily" as const,
        priority: 0.85,
      })),
    ...ETHIOPIAN_CITIES.flatMap((city) =>
      (Object.keys(CATEGORY_META) as Category[])
        .filter((c) => c !== "other")
        .map((cat) => ({
          url: `${baseUrl}/city/${city.slug}/${cat}`,
          lastModified: now,
          changeFrequency: "daily" as const,
          priority: 0.8,
        }))
    ),
    {
      url: `${baseUrl}/legal`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.3,
    },
  ];

  try {
    const { shops, items } = await loadCatalog();

    for (const shop of shops) {
      entries.push({
        url: `${baseUrl}/s/${encodeURIComponent(shop.channel)}`,
        lastModified: shop.lastActiveAt ? new Date(shop.lastActiveAt) : now,
        changeFrequency: "hourly",
        priority: shop.featured ? 0.95 : 0.85,
      });
    }

    for (const item of items.slice(0, 1000)) {
      entries.push({
        url: `${baseUrl}/p/${encodeURIComponent(item.channel)}/${item.messageId}`,
        lastModified: item.postedAt ? new Date(item.postedAt) : now,
        changeFrequency: "daily",
        priority: item.status === "available" ? 0.75 : 0.4,
      });
    }
  } catch (error) {
    console.error("[sitemap] Failed to load catalog for sitemap:", error);
  }

  return entries;
}
