import { NextResponse } from "next/server";
import { getShopInsights } from "@/lib/analytics";
import { getAuthenticatedMerchantChannel } from "@/lib/merchant-auth";
import { getMongoDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

interface MerchantShopDoc {
  telegramHandle: string;
  name?: string;
  bio?: string | null;
  phone?: string | null;
  location?: string | null;
  deliveryNote?: string | null;
  announcement?: string | null;
  businessHours?: string | null;
  claimed?: boolean;
  featured?: boolean;
  featuredUntil?: Date | string | null;
  botConnected?: boolean;
  syncMode?: string;
  isActive?: boolean;
  lastSyncedAt?: Date | string | null;
}

interface MerchantProductDoc {
  channel: string;
  messageId: number;
  postUrl?: string;
  title?: string | null;
  rawCaption?: string;
  postType?: string | null;
  category?: string;
  size?: string | null;
  brand?: string | null;
  location?: string | null;
  priceETB?: number | null;
  status?: "available" | "sold";
  pinned?: boolean;
  archived?: boolean;
  source?: string;
  images?: string[];
  postedAt?: Date | string | null;
  viewsRaw?: string | null;
  soldReports?: number;
}

interface OfferDoc {
  offerId: string;
  channel: string;
  messageId: number;
  productTitle?: string;
  listedPriceETB?: number | null;
  offeredPriceETB: number;
  buyerName?: string | null;
  buyerContact: string;
  note?: string | null;
  status?: string;
  counterPriceETB?: number | null;
  merchantNote?: string | null;
  createdAt?: Date | string | null;
  updatedAt?: Date | string | null;
}

interface BoostDoc {
  boostId: string;
  channel: string;
  plan: string;
  planLabel?: string;
  amountETB: number;
  durationDays?: number;
  paymentMethod: string;
  receiptRef: string;
  note?: string | null;
  status: string;
  createdAt?: Date | string | null;
}

function toIso(val: Date | string | null | undefined): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

export async function GET() {
  const channel = await getAuthenticatedMerchantChannel();
  if (!channel) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getMongoDb().catch(() => null);
  if (!db) {
    return NextResponse.json(
      { error: "Database connection unavailable." },
      { status: 503 }
    );
  }

  const [shopDoc, productDocs, offerDocs, boostDocs, insights] = await Promise.all([
    db.collection<MerchantShopDoc>("shops").findOne({ telegramHandle: channel }),
    db
      .collection<MerchantProductDoc>("products")
      .find({ channel, isProduct: { $ne: false } })
      .sort({ pinned: -1, postedAt: -1, messageId: -1 })
      .limit(300)
      .toArray(),
    db
      .collection<OfferDoc>("offers")
      .find({ channel })
      .sort({ createdAt: -1 })
      .limit(60)
      .toArray(),
    db
      .collection<BoostDoc>("boost_requests")
      .find({ channel })
      .sort({ createdAt: -1 })
      .limit(15)
      .toArray(),
    getShopInsights(channel, 14),
  ]);

  const products = productDocs.map((doc) => ({
    messageId: doc.messageId,
    postUrl: doc.postUrl || `https://t.me/${channel}/${doc.messageId}`,
    title: doc.title?.trim() || `Listing #${doc.messageId}`,
    rawCaption: doc.rawCaption ?? "",
    postType: doc.postType ?? "product",
    category: doc.category ?? "other",
    size: doc.size ?? null,
    brand: doc.brand ?? null,
    location: doc.location ?? null,
    priceETB: typeof doc.priceETB === "number" ? doc.priceETB : null,
    status: doc.status === "sold" ? "sold" : "available",
    pinned: doc.pinned === true,
    archived: doc.archived === true,
    source: doc.source ?? "telegram_sync",
    image: Array.isArray(doc.images) && doc.images[0] ? doc.images[0] : null,
    postedAt: toIso(doc.postedAt),
    viewsRaw: doc.viewsRaw ?? null,
    soldReports: typeof doc.soldReports === "number" ? doc.soldReports : 0,
  }));

  const productById = new Map(products.map((p) => [p.messageId, p]));

  const offers = offerDocs.map((doc) => ({
    offerId: doc.offerId,
    messageId: doc.messageId,
    productTitle:
      doc.productTitle ||
      productById.get(doc.messageId)?.title ||
      `Listing #${doc.messageId}`,
    listedPriceETB:
      typeof doc.listedPriceETB === "number" ? doc.listedPriceETB : null,
    offeredPriceETB: doc.offeredPriceETB,
    buyerName: doc.buyerName ?? null,
    buyerContact: doc.buyerContact,
    note: doc.note ?? null,
    status: doc.status ?? "pending",
    counterPriceETB:
      typeof doc.counterPriceETB === "number" ? doc.counterPriceETB : null,
    merchantNote: doc.merchantNote ?? null,
    createdAt: toIso(doc.createdAt),
  }));

  const boostRequests = boostDocs.map((doc) => ({
    boostId: doc.boostId,
    plan: doc.plan,
    planLabel: doc.planLabel ?? doc.plan,
    amountETB: doc.amountETB,
    durationDays: doc.durationDays ?? 7,
    paymentMethod: doc.paymentMethod,
    receiptRef: doc.receiptRef,
    note: doc.note ?? null,
    status: doc.status,
    createdAt: toIso(doc.createdAt),
  }));

  const topProducts = insights.topProducts.map((tp) => {
    const matched = productById.get(tp.messageId);
    return {
      messageId: tp.messageId,
      title: matched?.title ?? `Listing #${tp.messageId}`,
      priceETB: matched?.priceETB ?? null,
      image: matched?.image ?? null,
      productViews: tp.productViews,
      telegramClicks: tp.telegramClicks,
    };
  });

  return NextResponse.json({
    channel,
    shop: {
      channel,
      name: shopDoc?.name?.trim() || `@${channel}`,
      bio: shopDoc?.bio ?? "",
      phone: shopDoc?.phone ?? "",
      location: shopDoc?.location ?? "",
      deliveryNote: shopDoc?.deliveryNote ?? "",
      announcement: shopDoc?.announcement ?? "",
      businessHours: shopDoc?.businessHours ?? "",
      claimed: shopDoc?.claimed === true,
      featured: shopDoc?.featured === true,
      featuredUntil: toIso(shopDoc?.featuredUntil),
      botConnected:
        shopDoc?.botConnected === true || shopDoc?.syncMode === "bot",
      isActive: shopDoc?.isActive !== false,
      lastSyncedAt: toIso(shopDoc?.lastSyncedAt),
    },
    products,
    offers,
    boostRequests,
    insights: {
      ...insights,
      topProducts,
    },
  });
}
