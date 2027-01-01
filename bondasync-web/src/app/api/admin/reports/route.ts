import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { recordAdminAudit } from "@/lib/admin-audit";
import { invalidateCatalogCache } from "@/lib/listings";
import { getMongoDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const channel =
    typeof body.channel === "string"
      ? body.channel.trim().replace(/^@+/, "").toLowerCase()
      : "";
  const messageId =
    typeof body.messageId === "number"
      ? Math.trunc(body.messageId)
      : Number.NaN;
  const action = body.action === "archive" ? "archive" : body.action === "dismiss" ? "dismiss" : null;

  if (!/^[a-z0-9_]{3,64}$/.test(channel) || !Number.isInteger(messageId) || messageId <= 0 || !action) {
    return NextResponse.json(
      { error: "Valid channel, messageId, and action (archive|dismiss) are required." },
      { status: 400 }
    );
  }

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json({ error: "MongoDB is not configured." }, { status: 503 });
  }

  const now = new Date();
  if (action === "archive") {
    await db.collection("products").updateOne(
      { channel, messageId },
      { $set: { archived: true, underReview: false, moderatedAt: now, updatedAt: now } }
    );
  } else {
    await db.collection("products").updateOne(
      { channel, messageId },
      { $set: { scamReports: 0, underReview: false, moderatedAt: now, updatedAt: now } }
    );
  }

  invalidateCatalogCache();
  void recordAdminAudit({
    action: `listing.report_${action}`,
    target: `@${channel}/${messageId}`,
    request,
  });
  return NextResponse.json({ ok: true, channel, messageId, action });
}
