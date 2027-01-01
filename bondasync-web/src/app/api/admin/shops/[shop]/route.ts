import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { recordAdminAudit } from "@/lib/admin-audit";
import { invalidateCatalogCache } from "@/lib/listings";
import { getMongoDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ shop: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { shop } = await context.params;
  const channel = decodeURIComponent(shop).trim().toLowerCase();
  if (!channel) {
    return NextResponse.json({ error: "Invalid channel handle" }, { status: 400 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    isActive?: unknown;
    featured?: unknown;
    claimed?: unknown;
    syncTier?: unknown;
    approveClaim?: unknown;
    rejectClaim?: unknown;
    resetHealth?: unknown;
  };

  const db = await getMongoDb();
  if (!db) {
    return NextResponse.json({ error: "MongoDB is not configured." }, { status: 503 });
  }

  const now = new Date();
  const updateSet: Record<string, unknown> = { updatedAt: now };

  if (typeof body.isActive === "boolean") updateSet.isActive = body.isActive;
  if (typeof body.featured === "boolean") updateSet.featured = body.featured;
  if (typeof body.claimed === "boolean") updateSet.claimed = body.claimed;
  if (
    body.syncTier === "hot" ||
    body.syncTier === "warm" ||
    body.syncTier === "cold"
  ) {
    updateSet.syncTier = body.syncTier;
  }

  if (body.approveClaim === true) {
    updateSet.claimed = true;
    updateSet.claimVerifiedAt = now;
  }
  if (body.rejectClaim === true) {
    updateSet.claimContact = null;
    updateSet.claimRequestedAt = null;
  }
  if (body.resetHealth === true) {
    updateSet.healthStatus = "healthy";
    updateSet.consecutiveFailures = 0;
    updateSet.backoffUntil = null;
    updateSet.lastError = null;
  }

  await db
    .collection("shops")
    .updateOne({ telegramHandle: channel }, { $set: updateSet });

  invalidateCatalogCache();
  const changedFields = Object.keys(updateSet).filter((k) => k !== "updatedAt");
  void recordAdminAudit({
    action: "shop.update",
    target: `@${channel}`,
    details: changedFields.join(", "),
    request,
  });
  return NextResponse.json({ ok: true, channel, updated: updateSet });
}
