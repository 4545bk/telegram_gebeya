import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  createAdminOtpChallenge,
  createAdminSessionToken,
  isAdmin2faEnabled,
  isAdminConfigured,
  verifyAdminOtpChallenge,
  verifyAdminPassword,
} from "@/lib/admin-auth";
import { recordAdminAudit } from "@/lib/admin-audit";
import { checkRateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import {
  getRequestClientContext,
  sendAdminTelegramAlert,
} from "@/lib/security-alerts";
import { callTelegramApi } from "@/lib/telegram-bot";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const limit = checkRateLimit(request, {
    namespace: "admin-auth",
    limit: 10,
    windowMs: 15 * 60 * 1000,
  });
  if (!limit.allowed) {
    return rateLimitedResponse(limit.retryAfterSeconds);
  }

  if (!isAdminConfigured()) {
    return NextResponse.json(
      { error: "ADMIN_PASSWORD is not configured on the server." },
      { status: 503 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    password?: unknown;
    challengeToken?: unknown;
    otp?: unknown;
  };

  // Step 2: Verify 6-digit Telegram OTP when 2FA is active
  if (typeof body.challengeToken === "string" && typeof body.otp === "string") {
    if (!verifyAdminOtpChallenge(body.challengeToken, body.otp)) {
      void recordAdminAudit({
        action: "admin.login_2fa",
        outcome: "denied",
        details: "Invalid or expired Telegram 2FA code",
        request,
      });
      return NextResponse.json(
        { error: "Invalid or expired 6-digit Telegram code." },
        { status: 401 }
      );
    }

    const token = createAdminSessionToken();
    if (!token) {
      return NextResponse.json({ error: "Unable to create session." }, { status: 500 });
    }
    void recordAdminAudit({
      action: "admin.login_2fa",
      outcome: "ok",
      details: "2-Step Telegram OTP verified",
      request,
    });
    const response = NextResponse.json({ ok: true });
    response.cookies.set(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
    return response;
  }

  // Step 1: Verify Admin Password
  const password = typeof body.password === "string" ? body.password : "";
  if (!verifyAdminPassword(password)) {
    void recordAdminAudit({
      action: "admin.login",
      outcome: "denied",
      details: "Invalid password rejected",
      request,
    });
    void sendAdminTelegramAlert({
      severity: "warning",
      title: "Failed Admin Login Attempt",
      details: [
        `Client: ${getRequestClientContext(request)}`,
        "Action: Rejected invalid password on /api/admin/auth",
      ],
      actionUrl: "/admin",
      actionLabel: "Open Ops Admin",
    });
    return NextResponse.json({ error: "Invalid admin password." }, { status: 401 });
  }

  // If 2-Step Telegram OTP is enabled, dispatch 6-digit code instead of issuing cookie immediately
  if (isAdmin2faEnabled()) {
    const challenge = createAdminOtpChallenge();
    const adminChatId = process.env.TELEGRAM_ADMIN_CHAT_ID?.trim();
    if (challenge && adminChatId) {
      const sent = await callTelegramApi("sendMessage", {
        chat_id: adminChatId,
        text: `🔐 <b>HuluTera Admin 2-Step Login Code</b>\n\nYour 6-digit code: <code>${challenge.otp}</code>\nExpires in 5 minutes.\nClient: ${getRequestClientContext(request)}`,
        parse_mode: "HTML",
      });
      if (sent.ok) {
        return NextResponse.json({
          ok: false,
          requiresOtp: true,
          challengeToken: challenge.challengeToken,
          message: "Enter the 6-digit code sent to your admin Telegram chat.",
        });
      }
    }
  }

  const token = createAdminSessionToken();
  if (!token) {
    return NextResponse.json({ error: "Unable to create session." }, { status: 500 });
  }

  void recordAdminAudit({
    action: "admin.login",
    outcome: "ok",
    details: "Admin session issued",
    request,
  });

  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  });
  return response;
}

export async function DELETE(request: Request) {
  void recordAdminAudit({
    action: "admin.logout",
    outcome: "ok",
    request,
  });
  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
