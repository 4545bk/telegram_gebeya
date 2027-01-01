import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CATEGORY_META, formatETB } from "@/components/categories";
import { ProductDetailPageClient } from "@/components/ProductDetailPageClient";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { loadProductWithSimilar } from "@/lib/listings";
import { buildProductPageJsonLd, CANONICAL_SITE_URL } from "@/lib/product-schema";
import { getShopRatingSummary } from "@/lib/reviews";

export const revalidate = 60;

interface ProductPageProps {
  params: Promise<{ channel: string; messageId: string }>;
}

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const { channel, messageId } = await params;
  const parsedId = Number.parseInt(messageId, 10);
  const normalizedChannel = decodeURIComponent(channel).toLowerCase();

  if (!Number.isInteger(parsedId) || parsedId <= 0) {
    return { title: "Listing Not Found — HuluTera" };
  }

  const { item } = await loadProductWithSimilar(normalizedChannel, parsedId);
  if (!item) {
    return { title: "Listing Not Found — HuluTera" };
  }

  const priceText = formatETB(item.priceETB);
  const title = `${item.title} (${priceText}) — @${item.channel} | HuluTera`;
  const detailBits = [
    priceText,
    CATEGORY_META[item.category].label,
    item.size ? `Size ${item.size}` : null,
    item.location ? item.location : null,
    item.status === "sold" ? "Sold" : "Available",
  ].filter(Boolean);
  const description = `${detailBits.join(" · ")} from @${item.channel} on HuluTera.`;
  const ogImage = item.images[0] || `${CANONICAL_SITE_URL}/opengraph-image`;
  const canonicalUrl = `${CANONICAL_SITE_URL}/p/${encodeURIComponent(item.channel)}/${item.messageId}`;

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: "HuluTera (ሁሉ ተራ)",
      locale: "en_US",
      alternateLocale: ["am_ET"],
      type: "website",
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: item.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
  };
}

export default async function ProductDetailPage({ params }: ProductPageProps) {
  const { channel, messageId } = await params;
  const parsedId = Number.parseInt(messageId, 10);
  const normalizedChannel = decodeURIComponent(channel).toLowerCase();

  if (!Number.isInteger(parsedId) || parsedId <= 0) {
    notFound();
  }

  const [{ item, shop, similarItems, priceMeter, crossShopMatches }, ratingSummary] =
    await Promise.all([
      loadProductWithSimilar(normalizedChannel, parsedId),
      getShopRatingSummary(normalizedChannel).catch(() => null),
    ]);

  if (!item) {
    notFound();
  }

  const jsonLd = buildProductPageJsonLd(
    item,
    shop,
    CANONICAL_SITE_URL,
    new Date(),
    ratingSummary
  );

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteHeader compact />
      <ProductDetailPageClient
        item={item}
        shop={shop}
        similarItems={similarItems}
        priceMeter={priceMeter ?? null}
        crossShopMatches={crossShopMatches ?? []}
      />
      <SiteFooter note="Direct checkout happens with the merchant on Telegram. HuluTera indexes public Ethiopian channels." />
    </div>
  );
}
