import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getMongoDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

type ListingsTab = "scam" | "bait" | "sold" | "por" | "search";

const HIGH_TICKET_CATEGORIES = ["phones", "electronics", "cars", "furniture"];

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = await getMongoDb();
    if (!db) {
      return NextResponse.json(
        { error: "MongoDB is not configured." },
        { status: 503 }
      );
    }

    const url = new URL(request.url);
    const rawTab = url.searchParams.get("tab") ?? "scam";
    const tab: ListingsTab =
      rawTab === "bait" ||
      rawTab === "sold" ||
      rawTab === "por" ||
      rawTab === "search"
        ? rawTab
        : "scam";
    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);

    const col = db.collection<{
      channel: string;
      messageId: number;
      title?: string | null;
      category?: string;
      postType?: string;
      priceETB?: number | null;
      status?: string;
      pinned?: boolean;
      scamReports?: number;
      soldReports?: number;
      underReview?: boolean;
      images?: string[];
      postedAt?: Date | string | null;
      lastScamReportAt?: Date | string | null;
    }>("products");

    const baseActive = { archived: { $ne: true }, isProduct: { $ne: false } };
    const scamFilter = {
      ...baseActive,
      $or: [{ scamReports: { $gte: 1 } }, { underReview: true }],
    };
    const baitFilter = {
      ...baseActive,
      category: { $in: HIGH_TICKET_CATEGORIES },
      priceETB: { $gt: 0, $lt: 500 },
    };
    const soldFilter = {
      ...baseActive,
      soldReports: { $gte: 1 },
    };
    const porFilter = {
      ...baseActive,
      status: "available",
      $or: [{ priceETB: null }, { priceETB: { $exists: false } }],
    };

    let activeFilter: Record<string, unknown> = scamFilter;
    let sortSpec: Record<string, 1 | -1> = { scamReports: -1, lastScamReportAt: -1 };

    if (tab === "bait") {
      activeFilter = baitFilter;
      sortSpec = { priceETB: 1, postedAt: -1 };
    } else if (tab === "sold") {
      activeFilter = soldFilter;
      sortSpec = { soldReports: -1, postedAt: -1 };
    } else if (tab === "por") {
      activeFilter = porFilter;
      sortSpec = { postedAt: -1 };
    } else if (tab === "search") {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      activeFilter = escaped
        ? {
            ...baseActive,
            $or: [
              { title: { $regex: escaped, $options: "i" } },
              { channel: { $regex: escaped, $options: "i" } },
            ],
          }
        : baseActive;
      sortSpec = { postedAt: -1 };
    }

    const [scamCount, baitCount, soldCount, porCount, docs] = await Promise.all([
      col.countDocuments(scamFilter),
      col.countDocuments(baitFilter),
      col.countDocuments(soldFilter),
      col.countDocuments(porFilter),
      col
        .find(activeFilter, {
          projection: {
            channel: 1,
            messageId: 1,
            title: 1,
            category: 1,
            postType: 1,
            priceETB: 1,
            status: 1,
            pinned: 1,
            scamReports: 1,
            soldReports: 1,
            underReview: 1,
            images: { $slice: 1 },
            postedAt: 1,
            lastScamReportAt: 1,
          },
        })
        .sort(sortSpec)
        .limit(60)
        .toArray(),
    ]);

    const items = docs.map((d) => ({
      id: `${d.channel}__${d.messageId}`,
      channel: d.channel,
      messageId: d.messageId,
      title: d.title || `Listing #${d.messageId}`,
      category: d.category ?? "other",
      postType: d.postType ?? "product",
      priceETB: typeof d.priceETB === "number" ? d.priceETB : null,
      status: d.status === "sold" ? "sold" : "available",
      pinned: d.pinned === true,
      scamReports: d.scamReports ?? 0,
      soldReports: d.soldReports ?? 0,
      underReview: d.underReview === true,
      image: Array.isArray(d.images) && d.images[0] ? d.images[0] : null,
      postedAt: d.postedAt ? new Date(d.postedAt).toISOString() : null,
    }));

    return NextResponse.json({
      ok: true,
      tab,
      counts: {
        scam: scamCount,
        bait: baitCount,
        sold: soldCount,
        por: porCount,
      },
      items,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load listings queue";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
