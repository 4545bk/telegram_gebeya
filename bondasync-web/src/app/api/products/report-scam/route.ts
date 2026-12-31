import { NextResponse } from "next/server";
import { invalidateCatalogCache } from "@/lib/listings";
import { getMongoDb } from "@/lib/mongo";
import { checkRateLimit } from "@/lib/rate-limit";
import { sendAdminTelegramAlert } from "@/lib/security-alerts";

export const dynamic = "force-dynamic";

const ALLOWED_REASONS = new Set([
  "scam_deposit",
  "fake_price",
  "wrong_info",
  "duplicate",
]);

export async function POST(request: Request) {
  const rl = checkRateLimit(request, {
    namespace: "report-scam",
    limit: 10,
    windowMs: 10 * 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many reports submitted. Please try again in a few minutes." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const channel =
    typeof body.channel === "string"
      ? body.channel.trim().replace(/^@+/, "").toLowerCase()
      : "";
  const messageId =
    typeof body.messageId === "number"
      ? Math.trunc(body.messageId)
      : typeof body.messageId === "string"
        ? Number.parseInt(body.messageId, 10)
        : Number.NaN;
  const rawReason = typeof body.reason === "string" ? body.reason.trim() : "";
  const reason = ALLOWED_REASONS.has(rawReason) ? rawReason : "wrong_info";
  const note =
    typeof body.note === "string" ? body.note.trim().slice(0, 280) : null;

  if (!/^[a-z0-9_]{3,64}$/.test(channel) || !Number.isInteger(messageId) || messageId <= 0) {
    return NextResponse.json(
      { error: "Valid channel and messageId are required." },
      { status: 400 }
    );
  }

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json({ ok: true, persisted: false });
  }

  const now = new Date();
  await db.collection("scam_reports").insertOne({
    channel,
    messageId,
    reason,
    note,
    createdAt: now,
  });

  const updated = await db
    .collection<{ scamReports?: number }>("products")
    .findOneAndUpdate(
      { channel, messageId },
      {
        $inc: { scamReports: 1 },
        $set: { lastScamReportAt: now, updatedAt: now },
      },
      { returnDocument: "after" }
    );

  const count = updated?.scamReports ?? 1;
  if (count >= 3) {
    await db
      .collection("products")
      .updateOne(
        { channel, messageId },
        { $set: { underReview: true, updatedAt: now } }
      );
    invalidateCatalogCache();
  }

  void sendAdminTelegramAlert({
    severity: count >= 3 ? "critical" : "warning",
    title:
      count >= 3
        ? "Listing Auto-Hidden (3+ Scam Reports)"
        : "New Buyer Safety Report",
    details: [
      `Listing: @${channel} #${messageId}`,
      `Reason: ${reason}`,
      `Total reports: ${count}`,
      ...(note ? [`Note: ${note}`] : []),
    ],
    actionUrl: "/admin",
    actionLabel: "Review in Ops Admin",
  });

  return NextResponse.json({
    ok: true,
    persisted: true,
    scamReports: count,
    underReview: count >= 3,
  });
}
