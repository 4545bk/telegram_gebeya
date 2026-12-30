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

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
  "https://telegram-gebeya.vercel.app"
).replace(/\/+$/, "");

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Telegram Gebeya — Search Every Ethiopian Telegram Shop",
  description:
    "Search phones, electronics, fashion, shoes, furniture, cosmetics, and cars synced automatically from public Ethiopian Telegram channels. Filter by price, category, size, and availability.",
  appleWebApp: {
    capable: true,
    title: "TG Gebeya",
    statusBarStyle: "default",
  },
  openGraph: {
    title: "Telegram Gebeya — Search Every Ethiopian Telegram Shop",
    description:
      "Every Telegram shop in Ethiopia, one search. Filter phones, electronics, fashion, shoes, furniture, beauty, and cars by price, size, location, and live availability.",
    url: SITE_URL,
    siteName: "Telegram Gebeya",
    type: "website",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "Telegram Gebeya — Search Every Ethiopian Telegram Shop",
    description:
      "Every Telegram shop in Ethiopia, one search — synced live from public channels.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${fraunces.variable} ${notoEthiopic.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-dvh bg-canvas pb-20 font-sans text-ink antialiased lg:pb-0">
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
