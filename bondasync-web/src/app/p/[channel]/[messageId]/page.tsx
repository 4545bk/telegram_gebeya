import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CATEGORY_META, formatETB } from "@/components/categories";
import { ProductDetailPageClient } from "@/components/ProductDetailPageClient";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { loadProductWithSimilar } from "@/lib/listings";

export const dynamic = "force-dynamic";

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
    return { title: "Listing Not Found — Telegram Gebeya" };
  }

  const { item } = await loadProductWithSimilar(normalizedChannel, parsedId);
  if (!item) {
    return { title: "Listing Not Found — Telegram Gebeya" };
  }

  const priceText = formatETB(item.priceETB);
  const title = `${item.title} (${priceText}) — @${item.channel} | Telegram Gebeya`;
  const detailBits = [
    priceText,
    CATEGORY_META[item.category].label,
    item.size ? `Size ${item.size}` : null,
    item.location ? item.location : null,
    item.status === "sold" ? "Sold" : "Available",
  ].filter(Boolean);
  const description = `${detailBits.join(" · ")} from @${item.channel} on Telegram Gebeya.`;
  const ogImage = item.images[0];

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      ...(ogImage ? { images: [{ url: ogImage, alt: item.title }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(ogImage ? { images: [ogImage] } : {}),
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

  const { item, shop, similarItems } = await loadProductWithSimilar(
    normalizedChannel,
    parsedId
  );

  if (!item) {
    notFound();
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: item.title,
    description: item.rawCaption || item.title,
    image: item.images,
    category: CATEGORY_META[item.category].label,
    ...(item.brand ? { brand: { "@type": "Brand", name: item.brand } } : {}),
    offers: {
      "@type": "Offer",
      priceCurrency: "ETB",
      ...(item.priceETB !== null ? { price: item.priceETB } : {}),
      availability:
        item.status === "sold"
          ? "https://schema.org/OutOfStock"
          : "https://schema.org/InStock",
      url: item.postUrl,
      seller: {
        "@type": "Organization",
        name: shop?.name || `@${item.channel}`,
      },
    },
  };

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
      />
      <SiteFooter note="Direct checkout happens with the merchant on Telegram. Telegram Gebeya indexes public Ethiopian channels." />
    </div>
  );
}
