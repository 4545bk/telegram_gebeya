import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { createMerchantMagicToken } from "@/lib/merchant-auth";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ shop: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { shop } = await context.params;
  const channel = decodeURIComponent(shop).trim().toLowerCase();
  const token = createMerchantMagicToken(channel);
  if (!token) {
    return NextResponse.json(
      { error: "Unable to create magic link for this channel." },
      { status: 400 }
    );
  }

  const origin = new URL(request.url).origin;
  const loginUrl = `${origin}/api/merchant/auth?token=${encodeURIComponent(token)}`;
  return NextResponse.json({ ok: true, channel, loginUrl, expiresMinutes: 15 });
}
