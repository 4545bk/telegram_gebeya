import { getMongoDb } from "./mongo";

export interface AdminAuditEntry {
  id: string;
  action: string;
  target: string | null;
  outcome: "ok" | "denied" | "error";
  details: string | null;
  ipMasked: string;
  createdAt: string;
}

export interface RecordAdminAuditInput {
  action: string;
  target?: string | null;
  outcome?: "ok" | "denied" | "error";
  details?: string | null;
  request?: Request;
}

let auditIndexReady = false;

/**
 * Masks the last segment of an IPv4 or IPv6 address for privacy-preserving
 * security audit logs while still allowing abuse pattern detection.
 */
export function maskAuditIp(rawHeader: string | null | undefined): string {
  if (!rawHeader) return "unknown";
  const first = rawHeader.split(",")[0]?.trim() ?? "";
  if (!first) return "unknown";

  // IPv4
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(first)) {
    const parts = first.split(".");
    return `${parts[0]}.${parts[1]}.${parts[2]}.xxx`;
  }

  // IPv6
  if (first.includes(":")) {
    const parts = first.split(":");
    return `${parts.slice(0, 3).join(":")}:xxxx`;
  }

  return "unknown";
}

function extractClientIp(request?: Request): string {
  if (!request) return "server";
  const raw =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for") ??
    request.headers.get("x-real-ip");
  return maskAuditIp(raw);
}

/**
 * Non-blocking insert into `admin_logs` so audit logging never slows or breaks
 * an admin mutation even if MongoDB has a transient hiccup.
 */
export async function recordAdminAudit(
  input: RecordAdminAuditInput
): Promise<void> {
  try {
    const db = await getMongoDb();
    if (!db) return;

    const col = db.collection("admin_logs");
    if (!auditIndexReady) {
      auditIndexReady = true;
      void col
        .createIndex({ createdAt: -1 }, { background: true })
        .catch(() => undefined);
    }

    await col.insertOne({
      action: input.action.slice(0, 80),
      target: input.target ? input.target.slice(0, 120) : null,
      outcome: input.outcome ?? "ok",
      details: input.details ? input.details.slice(0, 300) : null,
      ipMasked: extractClientIp(input.request),
      createdAt: new Date(),
    });
  } catch {
    // Non-fatal: never fail an admin action due to audit write issues
  }
}

export async function listAdminAuditLogs(
  limit = 60,
  actionFilter?: string
): Promise<AdminAuditEntry[]> {
  const db = await getMongoDb();
  if (!db) return [];

  const safeLimit = Math.max(1, Math.min(200, Math.trunc(limit)));
  const filter =
    actionFilter && actionFilter !== "all"
      ? { action: actionFilter.trim() }
      : {};

  const docs = await db
    .collection<{
      _id: unknown;
      action?: string;
      target?: string | null;
      outcome?: "ok" | "denied" | "error";
      details?: string | null;
      ipMasked?: string;
      createdAt?: Date | string;
    }>("admin_logs")
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(safeLimit)
    .toArray();

  return docs.map((d) => ({
    id: String(d._id),
    action: String(d.action ?? "unknown"),
    target: d.target ?? null,
    outcome: d.outcome === "denied" || d.outcome === "error" ? d.outcome : "ok",
    details: d.details ?? null,
    ipMasked: String(d.ipMasked ?? "unknown"),
    createdAt: d.createdAt
      ? new Date(d.createdAt).toISOString()
      : new Date().toISOString(),
  }));
}
