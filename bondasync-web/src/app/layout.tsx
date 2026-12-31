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
    "Search phones, electronics, fashion, shoes, furniture, cosmetics, cars, and more synced live from verified Ethiopian Telegram channels across Addis Ababa, Hawassa, Adama, Bahir Dar, Dire Dawa & Ethiopia. ሁሉ ተራ — የኢትዮጵያ ቴሌግራም ገበያ።",
  keywords: [
    "HuluTera",
    "ሁሉ ተራ",
    "Hulu Tera",
    "hulutera.com",
    "Ethiopia marketplace",
    "Ethiopian Telegram shops",
    "Addis Ababa online shopping",
    "iPhone price in Ethiopia",
    "cars for sale in Addis Ababa",
    "laptops in Ethiopia",
    "Hawassa shopping",
    "Bahir Dar shops",
    "የኢትዮጵያ ኦንላይን ገበያ",
    "ቴሌግራም ሱቅ",
    "አዲስ አበባ ገበያ",
  ],
  authors: [{ name: "HuluTera Ethiopia" }],
  creator: "HuluTera",
  publisher: "HuluTera Ethiopia",
  category: "shopping",
  alternates: {
    canonical: SITE_URL,
    languages: {
      "en-ET": SITE_URL,
      "am-ET": SITE_URL,
      "x-default": SITE_URL,
    },
    types: {
      "application/rss+xml": `${SITE_URL}/feed.xml`,
    },
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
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
    title: "HuluTera (ሁሉ ተራ) — Every Ethiopian Telegram Shop, One Search",
    description:
      "Every Telegram shop in Ethiopia, one search. Filter phones, electronics, fashion, shoes, furniture, beauty, and cars by ETB price, city, size, and live availability.",
    url: SITE_URL,
    siteName: "HuluTera (ሁሉ ተራ)",
    type: "website",
    locale: "en_US",
    alternateLocale: ["am_ET", "en_GB"],
  },
  twitter: {
    card: "summary_large_image",
    title: "HuluTera (ሁሉ ተራ) — Every Ethiopian Telegram Shop, One Search",
    description:
      "Compare live ETB prices across verified Ethiopian Telegram shops in Addis Ababa, Hawassa, Bahir Dar, Adama & more.",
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
        "@id": `${SITE_URL}/#website`,
        name: "HuluTera",
        alternateName: ["ሁሉ ተራ", "Hulu Tera", "HuluTera Ethiopia", "hulutera.com"],
        url: SITE_URL,
        inLanguage: ["en-ET", "am-ET"],
        description:
          "Ethiopia's live Telegram-to-Web marketplace indexing verified Ethiopian Telegram shops across phones, electronics, cars, fashion, shoes, furniture, and beauty.",
        publisher: {
          "@id": `${SITE_URL}/#organization`,
        },
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${SITE_URL}/?q={search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: "HuluTera",
        alternateName: ["ሁሉ ተራ", "Hulu Tera"],
        url: SITE_URL,
        logo: {
          "@type": "ImageObject",
          url: `${SITE_URL}/icon.svg`,
        },
        sameAs: ["https://t.me/HuluTeraBot"],
        areaServed: {
          "@type": "Country",
          name: "Ethiopia",
        },
        contactPoint: {
          "@type": "ContactPoint",
          contactType: "customer support",
          availableLanguage: ["English", "Amharic"],
        },
        knowsAbout: [
          "HuluTera",
          "Ethiopian Online Marketplace",
          "Ethiopian Telegram Shops",
          "Addis Ababa Shopping",
          "ETB Price Comparison",
          "Phones and Laptops in Ethiopia",
          "Cars for Sale in Addis Ababa",
        ],
      },
      {
        "@type": "ItemList",
        "@id": `${SITE_URL}/#navigation`,
        name: "HuluTera Marketplace Navigation",
        itemListElement: [
          {
            "@type": "SiteNavigationElement",
            position: 1,
            name: "Today's Deals / የዛሬ ቅናሾች",
            url: `${SITE_URL}/trending`,
          },
          {
            "@type": "SiteNavigationElement",
            position: 2,
            name: "Verified Shops / ሱቆች",
            url: `${SITE_URL}/shops`,
          },
          {
            "@type": "SiteNavigationElement",
            position: 3,
            name: "Addis Ababa / አዲስ አበባ",
            url: `${SITE_URL}/city/addis-ababa`,
          },
          {
            "@type": "SiteNavigationElement",
            position: 4,
            name: "Phones / ስልኮች",
            url: `${SITE_URL}/c/phones`,
          },
          {
            "@type": "SiteNavigationElement",
            position: 5,
            name: "Electronics & Laptops / ኤሌክትሮኒክስ",
            url: `${SITE_URL}/c/electronics`,
          },
          {
            "@type": "SiteNavigationElement",
            position: 6,
            name: "Cars / መኪኖች",
            url: `${SITE_URL}/c/cars`,
          },
          {
            "@type": "SiteNavigationElement",
            position: 7,
            name: "Fashion / ፋሽን",
            url: `${SITE_URL}/c/fashion`,
          },
          {
            "@type": "SiteNavigationElement",
            position: 8,
            name: "List Your Shop / ሱቅ ያስገቡ",
            url: `${SITE_URL}/submit`,
          },
        ],
      },
    ],
  };

  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${fraunces.variable} ${notoEthiopic.variable}`}
      suppressHydrationWarning
    >
      <head>
        <link
          rel="search"
          type="application/opensearchdescription+xml"
          href="/opensearch.xml"
          title="HuluTera Search"
        />
      </head>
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
