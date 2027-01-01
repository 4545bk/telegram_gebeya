import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { listAdminAuditLogs } from "@/lib/admin-audit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const url = new URL(request.url);
    const limitParam = Number.parseInt(url.searchParams.get("limit") ?? "60", 10);
    const action = url.searchParams.get("action") ?? undefined;
    const logs = await listAdminAuditLogs(
      Number.isFinite(limitParam) ? limitParam : 60,
      action
    );
    return NextResponse.json({ ok: true, logs });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load audit logs";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
