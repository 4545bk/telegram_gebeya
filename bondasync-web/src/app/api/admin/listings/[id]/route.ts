import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { recordAdminAudit } from "@/lib/admin-audit";
import { invalidateCatalogCache } from "@/lib/listings";
import { getMongoDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function parseCompositeListingId(raw: string): {
  channel: string;
  messageId: number;
} | null {
  const decoded = decodeURIComponent(raw).trim();
  const sep = decoded.lastIndexOf("__");
  if (sep <= 0) return null;
  const channel = decoded.slice(0, sep).toLowerCase();
  const messageId = Number.parseInt(decoded.slice(sep + 2), 10);
  if (
    !/^[a-z0-9_]{3,64}$/.test(channel) ||
    !Number.isInteger(messageId) ||
    messageId <= 0
  ) {
    return null;
  }
  return { channel, messageId };
}

export async function PATCH(request: Request, context: RouteContext) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const parsed = parseCompositeListingId(id);
  if (!parsed) {
    return NextResponse.json(
      { error: "Invalid listing identifier (expected channel__messageId)." },
      { status: 400 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    action?: unknown;
    status?: unknown;
    pinned?: unknown;
  };

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json(
      { error: "MongoDB is not configured." },
      { status: 503 }
    );
  }

  const { channel, messageId } = parsed;
  const now = new Date();
  const col = db.collection("products");

  if (body.action === "archive") {
    await col.updateOne(
      { channel, messageId },
      { $set: { archived: true, underReview: false, moderatedAt: now, updatedAt: now } }
    );
    invalidateCatalogCache();
    void recordAdminAudit({
      action: "listing.archive",
      target: `@${channel}/${messageId}`,
      request,
    });
    return NextResponse.json({ ok: true, action: "archive", channel, messageId });
  }

  if (body.action === "dismiss_report") {
    await col.updateOne(
      { channel, messageId },
      {
        $set: {
          scamReports: 0,
          soldReports: 0,
          underReview: false,
          moderatedAt: now,
          updatedAt: now,
        },
      }
    );
    invalidateCatalogCache();
    void recordAdminAudit({
      action: "listing.dismiss_report",
      target: `@${channel}/${messageId}`,
      request,
    });
    return NextResponse.json({
      ok: true,
      action: "dismiss_report",
      channel,
      messageId,
    });
  }

  if (body.action === "set_status") {
    const nextStatus = body.status === "sold" ? "sold" : "available";
    await col.updateOne(
      { channel, messageId },
      { $set: { status: nextStatus, updatedAt: now } }
    );
    invalidateCatalogCache();
    void recordAdminAudit({
      action: `listing.status_${nextStatus}`,
      target: `@${channel}/${messageId}`,
      request,
    });
    return NextResponse.json({
      ok: true,
      action: "set_status",
      status: nextStatus,
      channel,
      messageId,
    });
  }

  if (body.action === "set_pinned") {
    const nextPinned = body.pinned === true;
    await col.updateOne(
      { channel, messageId },
      { $set: { pinned: nextPinned, updatedAt: now } }
    );
    invalidateCatalogCache();
    void recordAdminAudit({
      action: nextPinned ? "listing.pin" : "listing.unpin",
      target: `@${channel}/${messageId}`,
      request,
    });
    return NextResponse.json({
      ok: true,
      action: "set_pinned",
      pinned: nextPinned,
      channel,
      messageId,
    });
  }

  return NextResponse.json({ error: "Unsupported listing action." }, { status: 400 });
}
