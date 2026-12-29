import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "BondaSync — Addis Ababa Telegram-to-Web Storefronts & Gebeya Search",
  description:
    "Search Addis Ababa Bonda & thrift clothing synced automatically from public Telegram channels. Filter by price, size, and availability.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={plusJakarta.variable}>
      <body className="min-h-screen bg-[#fafaf8] text-[#111110] antialiased">
        {children}
      </body>
    </html>
  );
}
