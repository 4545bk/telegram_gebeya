import path from "node:path";
import type { NextConfig } from "next";

const CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://telegram.org",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://cdn.hulutera.com https://*.hulutera.com https://*.r2.dev https://*.telesco.pe https://*.telegram-cdn.org https://*.cdn-telegram.org https://t.me",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self' https://telegram.org",
  "frame-src 'self' https://www.openstreetmap.org",
  "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const PUBLIC_EDGE_CACHE_HEADERS = [
  {
    key: "Cache-Control",
    value: "public, s-maxage=60, stale-while-revalidate=300",
  },
];

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(__dirname),
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "cdn.hulutera.com" },
      { protocol: "https", hostname: "**.hulutera.com" },
      { protocol: "https", hostname: "**.r2.dev" },
      { protocol: "https", hostname: "**.telesco.pe" },
      { protocol: "https", hostname: "**.cdn-telegram.org" },
      { protocol: "https", hostname: "**.telegram-cdn.org" },
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
          { key: "Content-Security-Policy", value: CSP_DIRECTIVES },
        ],
      },
      // Cloudflare + Vercel Edge micro-caching for public read-only catalog & SEO routes
      // (Never touches /admin*, /merchant*, or /api/*)
      { source: "/", headers: PUBLIC_EDGE_CACHE_HEADERS },
      { source: "/shops", headers: PUBLIC_EDGE_CACHE_HEADERS },
      { source: "/categories", headers: PUBLIC_EDGE_CACHE_HEADERS },
      { source: "/trending", headers: PUBLIC_EDGE_CACHE_HEADERS },
      { source: "/map", headers: PUBLIC_EDGE_CACHE_HEADERS },
      { source: "/s/:shop", headers: PUBLIC_EDGE_CACHE_HEADERS },
      { source: "/c/:category", headers: PUBLIC_EDGE_CACHE_HEADERS },
      { source: "/city/:slug*", headers: PUBLIC_EDGE_CACHE_HEADERS },
      { source: "/p/:channel/:messageId", headers: PUBLIC_EDGE_CACHE_HEADERS },
    ];
  },
};

export default nextConfig;
