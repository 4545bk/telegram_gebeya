import type { MetadataRoute } from "next";

function getBaseUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    "https://telegram-gebeya.vercel.app";
  return raw.replace(/\/+$/, "");
}

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getBaseUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/api/", "/s/*/insights"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
