import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  createAdminSessionToken,
  isAdminConfigured,
  verifyAdminPassword,
} from "@/lib/admin-auth";
import { recordAdminAudit } from "@/lib/admin-audit";
import { checkRateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import {
  getRequestClientContext,
  sendAdminTelegramAlert,
} from "@/lib/security-alerts";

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

  const body = (await request.json().catch(() => ({}))) as { password?: unknown };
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
