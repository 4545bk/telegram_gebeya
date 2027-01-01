import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { inferItemCity } from "@/lib/cities";
import { loadCatalog } from "@/lib/listings";
import { getMongoDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

const MATRIX_CITIES = [
  "Addis Ababa",
  "Hawassa",
  "Adama",
  "Bahir Dar",
  "Dire Dawa",
  "Mekelle",
  "Gondar",
  "Jimma",
] as const;

const MATRIX_CATEGORIES = [
  { key: "phones", label: "Phones" },
  { key: "electronics", label: "Electronics" },
  { key: "cars", label: "Cars" },
  { key: "fashion", label: "Fashion" },
  { key: "shoes", label: "Shoes" },
  { key: "furniture", label: "Furniture" },
  { key: "cosmetics", label: "Beauty" },
  { key: "home", label: "Home" },
  { key: "real_estate", label: "Real Estate" },
  { key: "jobs", label: "Jobs" },
] as const;

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [{ items }, db] = await Promise.all([
      loadCatalog(),
      getMongoDb().catch(() => null),
    ]);

    // Build live Category × Ethiopian City Supply Gap Matrix (Mission 21)
    const matrixCounts = new Map<string, Map<string, number>>();
    const categoryTotals = new Map<string, number>();

    for (const cat of MATRIX_CATEGORIES) {
      matrixCounts.set(cat.key, new Map());
      categoryTotals.set(cat.key, 0);
    }

    for (const item of items) {
      if (item.status !== "available") continue;
      let bucketKey: string = item.category;
      if (item.postType === "job") bucketKey = "jobs";
      else if (item.postType === "real_estate") bucketKey = "real_estate";
      else if (!matrixCounts.has(bucketKey)) {
        if (bucketKey === "jacket" || bucketKey === "pants" || bucketKey === "shirt") {
          bucketKey = "fashion";
        } else {
          continue;
        }
      }

      const city = inferItemCity(item) ?? "Addis Ababa";
      categoryTotals.set(bucketKey, (categoryTotals.get(bucketKey) ?? 0) + 1);
      const cityMap = matrixCounts.get(bucketKey);
      if (cityMap && (MATRIX_CITIES as readonly string[]).includes(city)) {
        cityMap.set(city, (cityMap.get(city) ?? 0) + 1);
      }
    }

    const supplyMatrix = MATRIX_CATEGORIES.map((cat) => {
      const total = categoryTotals.get(cat.key) ?? 0;
      const cityMap = matrixCounts.get(cat.key);
      const byCity: Record<string, number> = {};
      for (const city of MATRIX_CITIES) {
        byCity[city] = cityMap?.get(city) ?? 0;
      }
      const priority: "urgent" | "high" | "healthy" =
        total < 25 ? "urgent" : total < 60 ? "high" : "healthy";
      return {
        key: cat.key,
        label: cat.label,
        total,
        priority,
        byCity,
      };
    }).sort((a, b) => a.total - b.total);

    let jobs: Array<{
      id: string;
      mode: string;
      startedAt: string | null;
      durationMs: number;
      channelsTargeted: number;
      channelsSkippedCooldown: number;
      fastPathParsed: number;
      geminiParsed: number;
      cachedReused: number;
      soldFlipped: number;
      webpUploadedCount: number;
      errorCount: number;
      errorsSample: string[];
    }> = [];

    let failingShops: Array<{
      channel: string;
      consecutiveFailures: number;
      healthStatus: string;
      lastError: string | null;
      backoffUntil: string | null;
    }> = [];

    let queuedReplays: Array<{
      channel: string;
      priority: string;
      requestedAt: string | null;
    }> = [];

    if (db) {
      const [jobDocs, failDocs, queueDocs] = await Promise.all([
        db
          .collection("sync_jobs")
          .find({})
          .sort({ startedAt: -1 })
          .limit(25)
          .toArray(),
        db
          .collection<{
            telegramHandle: string;
            consecutiveFailures?: number;
            healthStatus?: string;
            lastError?: string | null;
            backoffUntil?: Date | string | null;
          }>("shops")
          .find({
            $or: [
              { consecutiveFailures: { $gt: 0 } },
              { healthStatus: { $in: ["degraded", "cooldown", "error"] } },
            ],
          })
          .sort({ consecutiveFailures: -1 })
          .limit(50)
          .toArray(),
        db
          .collection<{
            channel: string;
            priority?: string;
            requestedAt?: Date | string | null;
          }>("sync_queue")
          .find({ status: "queued" })
          .sort({ requestedAt: -1 })
          .limit(50)
          .toArray(),
      ]);

      jobs = jobDocs.map((j) => ({
        id: String(j._id),
        mode: String(j.mode ?? "sync"),
        startedAt: j.startedAt
          ? new Date(j.startedAt as string | Date).toISOString()
          : null,
        durationMs: Number(j.durationMs ?? 0),
        channelsTargeted: Number(j.channelsTargeted ?? 0),
        channelsSkippedCooldown: Number(j.channelsSkippedCooldown ?? 0),
        fastPathParsed: Number(j.fastPathParsed ?? 0),
        geminiParsed: Number(j.geminiParsed ?? 0),
        cachedReused: Number(j.cachedReused ?? 0),
        soldFlipped: Number(j.soldFlipped ?? 0),
        webpUploadedCount: Number(j.webpUploadedCount ?? 0),
        errorCount: Array.isArray(j.errors) ? j.errors.length : 0,
        errorsSample: Array.isArray(j.errors)
          ? j.errors.slice(0, 4).map((e) => String(e))
          : [],
      }));

      failingShops = failDocs.map((s) => ({
        channel: s.telegramHandle.toLowerCase(),
        consecutiveFailures: s.consecutiveFailures ?? 0,
        healthStatus: s.healthStatus ?? "degraded",
        lastError: s.lastError ?? null,
        backoffUntil: s.backoffUntil
          ? new Date(s.backoffUntil).toISOString()
          : null,
      }));

      queuedReplays = queueDocs.map((q) => ({
        channel: q.channel.toLowerCase(),
        priority: q.priority ?? "high",
        requestedAt: q.requestedAt
          ? new Date(q.requestedAt).toISOString()
          : null,
      }));
    }

    return NextResponse.json({
      ok: true,
      cities: MATRIX_CITIES,
      supplyMatrix,
      jobs,
      failingShops,
      queuedReplays,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load pipeline monitor";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
