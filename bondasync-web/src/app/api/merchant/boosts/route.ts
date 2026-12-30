import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getAuthenticatedMerchantChannel } from "@/lib/merchant-auth";
import { getMongoDb } from "@/lib/mongo";
import { BOOST_PLANS, type BoostPlanId } from "@/lib/offers";
import { checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const PAYMENT_METHODS = new Set(["telebirr", "chapa", "cbe_bank"]);

export async function POST(request: Request) {
  const channel = await getAuthenticatedMerchantChannel();
  if (!channel) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(request, {
    namespace: "merchant-boosts",
    limit: 10,
    windowMs: 60 * 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many boost requests submitted. Please wait before submitting another." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const planId =
    typeof body.plan === "string" && body.plan in BOOST_PLANS
      ? (body.plan as BoostPlanId)
      : null;
  if (!planId) {
    return NextResponse.json({ error: "Please select a valid boost plan." }, { status: 400 });
  }

  const paymentMethod =
    typeof body.paymentMethod === "string" && PAYMENT_METHODS.has(body.paymentMethod)
      ? body.paymentMethod
      : null;
  if (!paymentMethod) {
    return NextResponse.json(
      { error: "Please select Telebirr, Chapa, or CBE Bank." },
      { status: 400 }
    );
  }

  const receiptRef =
    typeof body.receiptRef === "string" ? body.receiptRef.trim().slice(0, 80) : "";
  if (receiptRef.length < 4) {
    return NextResponse.json(
      { error: "Please enter your payment receipt / transaction reference." },
      { status: 400 }
    );
  }

  const note =
    typeof body.note === "string" && body.note.trim()
      ? body.note.trim().slice(0, 200)
      : null;

  const db = await getMongoDb().catch(() => null);
  if (!db) {
    return NextResponse.json(
      { error: "Database connection unavailable." },
      { status: 503 }
    );
  }

  const plan = BOOST_PLANS[planId];
  const boostId = randomUUID();
  const now = new Date();

  await db.collection("boost_requests").insertOne({
    boostId,
    channel,
    plan: planId,
    planLabel: plan.label,
    amountETB: plan.amountETB,
    durationDays: plan.durationDays,
    paymentMethod,
    receiptRef,
    note,
    status: "pending",
    createdAt: now,
    updatedAt: now,
  });

  return NextResponse.json({
    ok: true,
    boostId,
    status: "pending",
  });
}
