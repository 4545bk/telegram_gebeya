import type { Metadata, Viewport } from "next";
import { Fraunces, Noto_Sans_Ethiopic, Plus_Jakarta_Sans } from "next/font/google";
import { AppProviders } from "@/components/AppProviders";
import { MobileTabBar } from "@/components/MobileTabBar";
import { NavigationProgressBar } from "@/components/NavigationProgressBar";
import { TelegramBridge } from "@/components/TelegramBridge";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-ui",
  display: "swap",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display-face",
  display: "swap",
  axes: ["opsz"],
});

const notoEthiopic = Noto_Sans_Ethiopic({
  subsets: ["ethiopic"],
  variable: "--font-ethiopic",
  display: "swap",
  preload: false,
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

const RAW_SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://www.hulutera.com"
).replace(/\/+$/, "");
const SITE_URL =
  RAW_SITE_URL === "https://hulutera.com"
    ? "https://www.hulutera.com"
    : RAW_SITE_URL;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "HuluTera (ሁሉ ተራ) — Every Ethiopian Telegram Shop, One Search",
  description:
    "Search phones, electronics, fashion, shoes, furniture, cosmetics, cars, and more synced automatically from public Ethiopian Telegram channels. Filter by price, category, size, and availability.",
  alternates: {
    canonical: SITE_URL,
    types: {
      "application/rss+xml": `${SITE_URL}/feed.xml`,
    },
  },
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim() || undefined,
    other: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION?.trim()
      ? { "msvalidate.01": process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION.trim() }
      : undefined,
  },
  appleWebApp: {
    capable: true,
    title: "HuluTera",
    statusBarStyle: "default",
  },
  openGraph: {
    title: "HuluTera — Every Ethiopian Telegram Shop, One Search",
    description:
      "Every Telegram shop in Ethiopia, one search. Filter phones, electronics, fashion, shoes, furniture, beauty, and cars by price, size, location, and live availability.",
    url: SITE_URL,
    siteName: "HuluTera",
    type: "website",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "HuluTera — Every Ethiopian Telegram Shop, One Search",
    description:
      "Every Telegram shop in Ethiopia, one search — synced live from public channels.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const websiteJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        name: "HuluTera",
        alternateName: ["ሁሉ ተራ", "Hulu Tera", "HuluTera Ethiopia"],
        url: SITE_URL,
        potentialAction: {
          "@type": "SearchAction",
          target: `${SITE_URL}/?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "Organization",
        name: "HuluTera",
        alternateName: "ሁሉ ተራ",
        url: SITE_URL,
        logo: `${SITE_URL}/icon.svg`,
        sameAs: ["https://t.me/HuluTeraBot"],
        areaServed: {
          "@type": "Country",
          name: "Ethiopia",
        },
      },
    ],
  };

  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${fraunces.variable} ${notoEthiopic.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-dvh bg-canvas pb-20 font-sans text-ink antialiased lg:pb-0">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
        />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-xl focus:bg-accent focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-accent-ink focus:shadow-card"
        >
          Skip to main content
        </a>
        <NavigationProgressBar />
        <TelegramBridge />
        <AppProviders>
          {children}
          <MobileTabBar />
        </AppProviders>
      </body>
    </html>
  );
}
