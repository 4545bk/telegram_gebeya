import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { recordAdminAudit } from "@/lib/admin-audit";
import { invalidateCatalogCache } from "@/lib/listings";
import { getMongoDb } from "@/lib/mongo";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ boostId: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { boostId } = await context.params;
  const cleanId = decodeURIComponent(boostId).trim();
  if (!cleanId) {
    return NextResponse.json({ error: "Invalid boost ID." }, { status: 400 });
  }

  const body = (await request.json().catch(() => ({}))) as { action?: unknown };
  if (body.action !== "approve" && body.action !== "reject") {
    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  }

  const db = await getMongoDb().catch(() => null);
  if (!db) {
    return NextResponse.json(
      { error: "Database connection unavailable." },
      { status: 503 }
    );
  }

  const boostsCol = db.collection<{
    boostId: string;
    channel: string;
    durationDays?: number;
  }>("boost_requests");
  const existing = await boostsCol.findOne({ boostId: cleanId });
  if (!existing) {
    return NextResponse.json({ error: "Boost request not found." }, { status: 404 });
  }

  const now = new Date();
  const nextStatus = body.action === "approve" ? "approved" : "rejected";

  await boostsCol.updateOne(
    { boostId: cleanId },
    { $set: { status: nextStatus, reviewedAt: now, updatedAt: now } }
  );

  if (body.action === "approve") {
    const durationDays =
      typeof existing.durationDays === "number" && existing.durationDays > 0
        ? existing.durationDays
        : 7;
    const featuredUntil = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);
    await db.collection("shops").updateOne(
      { telegramHandle: existing.channel },
      {
        $set: {
          featured: true,
          featuredUntil,
          updatedAt: now,
        },
      }
    );
    invalidateCatalogCache();
  }

  void recordAdminAudit({
    action: `boost.${nextStatus}`,
    target: `@${existing.channel} (${cleanId})`,
    request,
  });

  return NextResponse.json({ ok: true, boostId: cleanId, status: nextStatus });
}
