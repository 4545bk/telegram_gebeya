import { NextResponse } from "next/server";
import {
  createMerchantSessionToken,
  MERCHANT_COOKIE_NAME,
  verifyMerchantMagicToken,
} from "@/lib/merchant-auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token")?.trim();

  const verified = verifyMerchantMagicToken(token);
  if (!verified) {
    return NextResponse.redirect(new URL("/merchant?error=expired", url.origin));
  }

  const sessionToken = createMerchantSessionToken(verified.channel);
  if (!sessionToken) {
    return NextResponse.redirect(new URL("/merchant?error=config", url.origin));
  }

  const response = NextResponse.redirect(new URL("/merchant", url.origin));
  response.cookies.set(MERCHANT_COOKIE_NAME, sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 14 * 24 * 60 * 60,
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(MERCHANT_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
