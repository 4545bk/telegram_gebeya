import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { invalidateCatalogCache } from "@/lib/listings";
import { getAuthenticatedMerchantChannel } from "@/lib/merchant-auth";
import { getMongoDb } from "@/lib/mongo";
import { BOOST_PLANS, type BoostPlanId } from "@/lib/offers";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  cleanPaymentReference,
  verifyTelebirrBoostReceipt,
} from "@/lib/telebirr-verifier";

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

  const rawReceiptRef =
    typeof body.receiptRef === "string" ? body.receiptRef.trim().slice(0, 80) : "";
  const receiptRef = cleanPaymentReference(rawReceiptRef) || rawReceiptRef;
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

  // Anti-replay check: prevent the same transaction reference from activating multiple boosts
  const existing = await db.collection("boost_requests").findOne(
    {
      receiptRef,
      status: { $in: ["pending", "approved"] },
    },
    { projection: { boostId: 1, status: 1 } }
  );
  if (existing) {
    return NextResponse.json(
      {
        error:
          "This payment receipt reference has already been submitted. Contact @HuluTeraBot if you need help.",
      },
      { status: 409 }
    );
  }

  const plan = BOOST_PLANS[planId];
  const boostId = randomUUID();
  const now = new Date();

  let status: "pending" | "approved" = "pending";
  let verifiedBy: string | null = null;
  let verificationNote: string | null = null;
  let autoApproved = false;

  if (paymentMethod === "telebirr") {
    const verification = await verifyTelebirrBoostReceipt({
      receiptRef,
      expectedAmountETB: plan.amountETB,
    });

    if (verification.status === "VERIFIED") {
      status = "approved";
      verifiedBy = "telebirr_official";
      verificationNote = verification.reason;
      autoApproved = true;
    } else if (
      verification.status === "INVALID_FORMAT" ||
      verification.status === "NOT_FOUND" ||
      verification.status === "MISMATCH"
    ) {
      return NextResponse.json(
        { error: verification.reason },
        { status: 400 }
      );
    } else {
      // FALLBACK_MANUAL: Ethio Telecom unreachable or recipient env vars not configured yet
      verificationNote = verification.reason;
    }
  }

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
    status,
    verifiedBy,
    verificationNote,
    createdAt: now,
    updatedAt: now,
  });

  if (autoApproved) {
    const featuredUntil = new Date(now.getTime() + plan.durationDays * 86_400_000);
    await db.collection("shops").updateOne(
      { channel },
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

  return NextResponse.json({
    ok: true,
    boostId,
    status,
    autoApproved,
    message: autoApproved
      ? `Telebirr receipt ${receiptRef} verified with Ethio Telecom! Your Sponsored Boost is now LIVE.`
      : "Boost request submitted! Our Addis ops team verifies receipts quickly and activates your Featured badge.",
  });
}
