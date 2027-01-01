import { CATEGORY_META } from "@/components/categories";
import type { CatalogItem, ShopSummary } from "./listings";

const RAW_SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://www.hulutera.com"
).replace(/\/+$/, "");

export const CANONICAL_SITE_URL =
  RAW_SITE_URL === "https://hulutera.com"
    ? "https://www.hulutera.com"
    : RAW_SITE_URL;

function resolveItemCondition(condition: CatalogItem["condition"]): string {
  if (condition === "new") return "https://schema.org/NewCondition";
  if (condition === "used" || condition === "thrift") {
    return "https://schema.org/UsedCondition";
  }
  return "https://schema.org/NewCondition";
}

function buildPriceValidUntil(baseDate = new Date()): string {
  const future = new Date(baseDate.getTime() + 30 * 24 * 60 * 60 * 1000);
  return future.toISOString().slice(0, 10);
}

/**
 * Builds Google Search Console compliant JSON-LD (@graph) for `/p/[channel]/[messageId]`.
 *
 * Rules enforced to eliminate ALL Critical & Merchant Listing structured data errors:
 * 1. Only emit `@type: "Product"` when the item is a commercial listing with a real
 *    numeric `priceETB > 0` AND at least one valid photo (`images.length > 0`).
 *    (Price-on-request items, jobs, and photo-less posts emit clean `WebPage` + `BreadcrumbList`
 *    so Google never flags missing `offers.price` or missing `image`, and we never invent fake prices.)
 * 2. Every `Product` includes `image`, `brand`, `sku`, `mpn`, `itemCondition`, canonical `offers.url`,
 *    numeric `offers.price` + `priceCurrency: "ETB"`, `priceValidUntil`, `shippingDetails` (ET),
 *    and `hasMerchantReturnPolicy` (ET).
 * 3. Every page includes a valid `BreadcrumbList` for rich search breadcrumbs.
 */
export interface ProductRatingSummary {
  ratingValue: number;
  reviewCount: number;
  recentReviews?: Array<{
    authorName: string;
    rating: number;
    comment: string;
    createdAt: string;
  }>;
}

export function buildProductPageJsonLd(
  item: CatalogItem,
  shop: ShopSummary | null,
  siteUrl = CANONICAL_SITE_URL,
  now = new Date(),
  ratingSummary: ProductRatingSummary | null = null
): Record<string, unknown> {
  const cleanSiteUrl = siteUrl.replace(/\/+$/, "");
  const pageUrl = `${cleanSiteUrl}/p/${encodeURIComponent(item.channel)}/${item.messageId}`;
  const shopUrl = `${cleanSiteUrl}/s/${encodeURIComponent(item.channel)}`;
  const categoryUrl = `${cleanSiteUrl}/c/${encodeURIComponent(item.category)}`;
  const categoryLabel = CATEGORY_META[item.category]?.label ?? item.category;
  const sellerName = shop?.name?.trim() || `@${item.channel}`;
  const postType = item.postType ?? "product";

  const breadcrumbNode = {
    "@type": "BreadcrumbList",
    "@id": `${pageUrl}#breadcrumb`,
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "HuluTera",
        item: cleanSiteUrl,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: categoryLabel,
        item: categoryUrl,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: sellerName,
        item: shopUrl,
      },
      {
        "@type": "ListItem",
        position: 4,
        name: item.title,
        item: pageUrl,
      },
    ],
  };

  const validImages = item.images.filter(
    (src) => typeof src === "string" && /^https?:\/\//i.test(src.trim())
  );
  const hasRealPrice =
    typeof item.priceETB === "number" &&
    Number.isFinite(item.priceETB) &&
    item.priceETB > 0;
  const isCommercialProduct =
    postType === "product" || postType === "real_estate";

  // Non-product posts, photo-less posts, or "Price on request" listings emit clean WebPage + BreadcrumbList
  // rather than an incomplete Product/Offer that fails Google's critical Merchant Listings checks.
  if (!isCommercialProduct || !hasRealPrice || validImages.length === 0) {
    return {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebPage",
          "@id": `${pageUrl}#webpage`,
          url: pageUrl,
          name: item.title,
          description: (item.rawCaption || item.title).slice(0, 500),
          ...(validImages.length > 0
            ? { primaryImageOfPage: { "@type": "ImageObject", url: validImages[0] } }
            : {}),
          isPartOf: { "@id": `${cleanSiteUrl}/#website` },
          breadcrumb: { "@id": `${pageUrl}#breadcrumb` },
        },
        breadcrumbNode,
      ],
    };
  }

  const brandName = item.brand?.trim() || sellerName;
  const sku = `${item.channel}-${item.messageId}`;

  const productNode = {
    "@type": "Product",
    "@id": `${pageUrl}#product`,
    name: item.title,
    description: (item.rawCaption || item.title).slice(0, 5000),
    image: validImages,
    url: pageUrl,
    sku,
    mpn: sku.toUpperCase(),
    category: categoryLabel,
    brand: {
      "@type": "Brand",
      name: brandName,
    },
    offers: {
      "@type": "Offer",
      url: pageUrl,
      priceCurrency: "ETB",
      price: item.priceETB,
      priceValidUntil: buildPriceValidUntil(now),
      itemCondition: resolveItemCondition(item.condition),
      availability:
        item.status === "sold"
          ? "https://schema.org/OutOfStock"
          : "https://schema.org/InStock",
      seller: {
        "@type": "Organization",
        name: sellerName,
        url: shopUrl,
      },
      shippingDetails: {
        "@type": "OfferShippingDetails",
        shippingRate: {
          "@type": "MonetaryAmount",
          value: 0,
          currency: "ETB",
        },
        shippingDestination: {
          "@type": "DefinedRegion",
          addressCountry: "ET",
        },
        deliveryTime: {
          "@type": "ShippingDeliveryTime",
          handlingTime: {
            "@type": "QuantitativeValue",
            minValue: 0,
            maxValue: 1,
            unitCode: "DAY",
          },
          transitTime: {
            "@type": "QuantitativeValue",
            minValue: 0,
            maxValue: 2,
            unitCode: "DAY",
          },
        },
      },
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "ET",
        returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted",
      },
    },
    ...(ratingSummary && ratingSummary.reviewCount >= 1
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: ratingSummary.ratingValue,
            reviewCount: ratingSummary.reviewCount,
            bestRating: 5,
            worstRating: 1,
          },
          ...(ratingSummary.recentReviews &&
          ratingSummary.recentReviews.length > 0
            ? {
                review: ratingSummary.recentReviews.slice(0, 3).map((r) => ({
                  "@type": "Review",
                  author: { "@type": "Person", name: r.authorName },
                  datePublished: r.createdAt.slice(0, 10),
                  reviewBody: r.comment,
                  reviewRating: {
                    "@type": "Rating",
                    ratingValue: r.rating,
                    bestRating: 5,
                    worstRating: 1,
                  },
                })),
              }
            : {}),
        }
      : {}),
  };

  return {
    "@context": "https://schema.org",
    "@graph": [productNode, breadcrumbNode],
  };
}
