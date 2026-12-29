import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShopInsightsClient } from "@/components/ShopInsightsClient";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { getShopInsights } from "@/lib/analytics";
import { loadCatalog } from "@/lib/listings";

export const dynamic = "force-dynamic";

interface ShopInsightsPageProps {
  params: Promise<{ shop: string }>;
}

export async function generateMetadata({
  params,
}: ShopInsightsPageProps): Promise<Metadata> {
  const { shop } = await params;
  const normalized = decodeURIComponent(shop).toLowerCase();
  return {
    title: `@${normalized} Insights — Telegram Gebeya`,
    description: `Merchant storefront performance report for @${normalized} on Telegram Gebeya.`,
    robots: { index: false, follow: false },
  };
}

export default async function ShopInsightsPage({
  params,
}: ShopInsightsPageProps) {
  const { shop } = await params;
  const normalized = decodeURIComponent(shop).toLowerCase();

  const [catalog, insights] = await Promise.all([
    loadCatalog(normalized),
    getShopInsights(normalized, 14),
  ]);

  const summary = catalog.shops[0];
  if (!summary) {
    notFound();
  }

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <SiteHeader compact />
      <ShopInsightsClient
        shop={summary}
        insights={insights}
        items={catalog.items}
      />
      <SiteFooter note="Merchant analytics report powered by Telegram Gebeya." />
    </div>
  );
}
