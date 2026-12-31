import type { MetadataRoute } from "next";

function getBaseUrl(): string {
  const raw = (
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://www.hulutera.com"
  ).replace(/\/+$/, "");
  return raw === "https://hulutera.com" ? "https://www.hulutera.com" : raw;
}

const DISALLOW_PATHS = ["/admin", "/api/", "/s/*/insights"];

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getBaseUrl();
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: DISALLOW_PATHS },
      { userAgent: "Googlebot", allow: "/", disallow: DISALLOW_PATHS },
      { userAgent: "Bingbot", allow: "/", disallow: DISALLOW_PATHS },
      { userAgent: "DuckDuckBot", allow: "/", disallow: DISALLOW_PATHS },
      { userAgent: "Yandex", allow: "/", disallow: DISALLOW_PATHS },
      { userAgent: "Applebot", allow: "/", disallow: DISALLOW_PATHS },
      { userAgent: "OAI-SearchBot", allow: "/", disallow: DISALLOW_PATHS },
      { userAgent: "ChatGPT-User", allow: "/", disallow: DISALLOW_PATHS },
      { userAgent: "PerplexityBot", allow: "/", disallow: DISALLOW_PATHS },
      { userAgent: "Claude-SearchBot", allow: "/", disallow: DISALLOW_PATHS },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
