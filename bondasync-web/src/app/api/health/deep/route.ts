import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getCacheBackendMode } from "@/lib/cache";
import { getMongoDb } from "@/lib/mongo";
import { callTelegramApi } from "@/lib/telegram-bot";

export const dynamic = "force-dynamic";

async function checkR2Health(): Promise<{
  configured: boolean;
  reachable: boolean | null;
  latencyMs: number | null;
}> {
  const baseUrl = process.env.R2_PUBLIC_BASE_URL?.trim();
  if (!baseUrl) {
    return { configured: false, reachable: null, latencyMs: null };
  }
  const t0 = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const res = await fetch(baseUrl, { method: "HEAD", signal: controller.signal });
    clearTimeout(timer);
    // Any HTTP response (even 403/404 on bucket root) confirms R2 CDN edge is reachable
    return {
      configured: true,
      reachable: res.status > 0 && res.status < 500,
      latencyMs: Date.now() - t0,
    };
  } catch {
    return { configured: true, reachable: false, latencyMs: Date.now() - t0 };
  }
}

export async function GET(request: Request) {
  const startedAt = Date.now();
  const url = new URL(request.url);
  const wantAlert = url.searchParams.get("alert") === "1";

  let mongoConnected = false;
  let mongoLatencyMs: number | null = null;
  let activeShops = 0;
  let indexedListings = 0;
  let failingChannels = 0;
  let queuedReplays = 0;
  let workerLagMinutes: number | null = null;
  let lastJobMode: string | null = null;
  let lastJobErrorCount = 0;
  let mongoError: string | null = null;

  const dbStart = Date.now();
  try {
    const db = await getMongoDb();
    if (db) {
      await db.command({ ping: 1 });
      mongoLatencyMs = Date.now() - dbStart;
      mongoConnected = true;

      const [shopsCount, productsCount, failedCount, queueCount, lastJobs] =
        await Promise.all([
          db.collection("shops").countDocuments({ isActive: { $ne: false } }),
          db.collection("products").countDocuments({
            isProduct: { $ne: false },
            archived: { $ne: true },
          }),
          db.collection("shops").countDocuments({
            consecutiveFailures: { $gt: 0 },
          }),
          db.collection("sync_queue").countDocuments({ status: "queued" }),
          db
            .collection<{
              mode?: string;
              finishedAt?: Date | string;
              startedAt?: Date | string;
              errors?: unknown[];
            }>("sync_jobs")
            .find({})
            .sort({ startedAt: -1 })
            .limit(1)
            .toArray(),
        ]);

      activeShops = shopsCount;
      indexedListings = productsCount;
      failingChannels = failedCount;
      queuedReplays = queueCount;

      const latest = lastJobs[0];
      if (latest) {
        lastJobMode = latest.mode ?? "sync";
        lastJobErrorCount = Array.isArray(latest.errors) ? latest.errors.length : 0;
        const tsRaw = latest.finishedAt ?? latest.startedAt;
        if (tsRaw) {
          const ts = new Date(tsRaw).getTime();
          if (Number.isFinite(ts)) {
            workerLagMinutes = Math.max(0, Math.round((Date.now() - ts) / 60_000));
          }
        }
      }
    }
  } catch (error) {
    mongoLatencyMs = Date.now() - dbStart;
    mongoError = error instanceof Error ? error.message : "MongoDB ping failed";
  }

  const r2 = await checkR2Health();
  const cacheMode = getCacheBackendMode();

  const staleSyncWarning =
    workerLagMinutes !== null && workerLagMinutes > 90;
  const criticalSyncLag =
    workerLagMinutes !== null && workerLagMinutes > 360;

  const status: "healthy" | "degraded" | "down" = !mongoConnected
    ? "down"
    : criticalSyncLag ||
        failingChannels >= 10 ||
        r2.reachable === false
      ? "degraded"
      : "healthy";

  // Optional automated Telegram Admin alerting when called by cron or authenticated admin
  let alertDispatched = false;
  if (wantAlert && status !== "healthy") {
    const cronSecret = process.env.CRON_SECRET?.trim();
    const provided = request.headers.get("x-cron-secret")?.trim();
    const authorized =
      (cronSecret && provided === cronSecret) || (await isAdminAuthenticated());
    const adminChatId = process.env.TELEGRAM_ADMIN_CHAT_ID?.trim();
    if (authorized && adminChatId) {
      const msg = [
        `⚠️ HuluTera Deep Health Alert: ${status.toUpperCase()}`,
        `MongoDB: ${mongoConnected ? `OK (${mongoLatencyMs}ms)` : `DOWN (${mongoError})`}`,
        `Worker lag: ${workerLagMinutes !== null ? `${workerLagMinutes} min` : "unknown"}`,
        `Failing channels: ${failingChannels} | Queued replays: ${queuedReplays}`,
      ].join("\n");
      const res = await callTelegramApi("sendMessage", {
        chat_id: adminChatId,
        text: msg,
      });
      alertDispatched = res.ok;
    }
  }

  return NextResponse.json(
    {
      status,
      timestamp: new Date().toISOString(),
      totalCheckMs: Date.now() - startedAt,
      mongo: {
        connected: mongoConnected,
        latencyMs: mongoLatencyMs,
        error: mongoError,
      },
      r2,
      cache: {
        mode: cacheMode,
      },
      catalog: {
        activeShops,
        indexedListings,
        failingChannels,
        queuedReplays,
      },
      worker: {
        lastJobMode,
        workerLagMinutes,
        staleSyncWarning,
        lastJobErrorCount,
      },
      uptimeKuma: {
        ok: status !== "down",
        status,
        summary: `mongo=${mongoConnected ? `${mongoLatencyMs}ms` : "down"} shops=${activeShops} items=${indexedListings} lag=${workerLagMinutes ?? "na"}m`,
      },
      alertDispatched,
    },
    {
      status: status === "down" ? 503 : 200,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
