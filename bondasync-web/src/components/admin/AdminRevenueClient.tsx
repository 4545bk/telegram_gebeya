"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";

interface BoostRow {
  boostId: string;
  channel: string;
  planLabel: string;
  amountETB: number;
  durationDays: number;
  paymentMethod: string;
  receiptRef: string;
  note: string | null;
  status: string;
  createdAt: string | null;
  reviewedAt: string | null;
}

interface LeadValueRow {
  channel: string;
  views30d: number;
  clicks30d: number;
  ctrPercent: number;
  claimed: boolean;
  featured: boolean;
}

interface AuditLogRow {
  id: string;
  action: string;
  target: string | null;
  outcome: "ok" | "denied" | "error";
  details: string | null;
  ipMasked: string;
  createdAt: string;
}

interface RevenueResponse {
  ok: boolean;
  summary: {
    pendingBoosts: number;
    activeFeaturedShops: number;
    approvedRevenueETB: number;
    auditEntries: number;
  };
  boosts: BoostRow[];
  merchantLeadValue: LeadValueRow[];
  auditLogs: AuditLogRow[];
}

export function AdminRevenueClient() {
  const [data, setData] = useState<RevenueResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyBoost, setBusyBoost] = useState<string | null>(null);
  const [auditQuery, setAuditQuery] = useState("");

  const loadRevenue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/revenue", { cache: "no-store" });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error ?? `HTTP ${res.status}`);
      }
      setData((await res.json()) as RevenueResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load revenue data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRevenue();
  }, [loadRevenue]);

  const handleBoostAction = async (boostId: string, action: "approve" | "reject") => {
    setBusyBoost(boostId);
    try {
      const res = await fetch(`/api/admin/boosts/${encodeURIComponent(boostId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        await loadRevenue();
      }
    } finally {
      setBusyBoost(null);
    }
  };

  const filteredLogs = useMemo(() => {
    const q = auditQuery.trim().toLowerCase();
    const list = data?.auditLogs ?? [];
    if (!q) return list;
    return list.filter((l) =>
      `${l.action} ${l.target ?? ""} ${l.details ?? ""} ${l.ipMasked}`
        .toLowerCase()
        .includes(q)
    );
  }, [data, auditQuery]);

  return (
    <main id="main-content" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-accent">Monetization &amp; Governance</p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Revenue, Lead Value &amp; Security Audit
          </h1>
          <p className="mt-1 text-xs text-ink-2">
            Track boost requests, see which Ethiopian shops get the most free buyer clicks from HuluTera, and audit every operator action.
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void loadRevenue()}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink hover:border-line-strong"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-xs font-medium text-danger"
        >
          {error}
        </div>
      )}

      {/* KPI Strip */}
      <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
            <Wallet className="h-4 w-4 text-accent" aria-hidden="true" />
            Approved Boosts
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-ink">
            {data
              ? `${data.summary.approvedRevenueETB.toLocaleString("en-US")} ETB`
              : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-3">Recorded manual boosts</p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
            <TrendingUp className="h-4 w-4 text-gold" aria-hidden="true" />
            Pending Requests
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-ink">
            {data?.summary.pendingBoosts ?? 0}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-3">Awaiting receipt verification</p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
            <Star className="h-4 w-4 text-gold" aria-hidden="true" />
            Active Featured Slots
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-ink">
            {data?.summary.activeFeaturedShops ?? 0}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-3">Pinned storefronts</p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
            <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
            Audit Log Events
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-ink">
            {data?.summary.auditEntries ?? 0}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-3">Latest 60 operator actions</p>
        </div>
      </section>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        {/* Merchant Lead Value Pitch Table */}
        <section className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="font-display text-base font-semibold text-ink">
            Merchant Lead Value Report (30-Day Free Traffic)
          </h2>
          <p className="mt-0.5 text-xs text-ink-2">
            Shops receiving the highest free buyer clicks from HuluTera — your #1 warmest candidates when you launch paid boosts.
          </p>

          {!data || data.merchantLeadValue.length === 0 ? (
            <p className="mt-6 text-xs text-ink-3">
              Lead value rankings appear automatically as buyers click through to Telegram shops.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-line/70">
              {data.merchantLeadValue.map((row) => (
                <div
                  key={row.channel}
                  className="flex items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <Link
                      href={`/s/${encodeURIComponent(row.channel)}`}
                      target="_blank"
                      className="truncate font-semibold text-ink hover:text-accent"
                    >
                      @{row.channel}
                    </Link>
                    {row.claimed && (
                      <span className="rounded-full bg-gold-soft px-1.5 py-0.5 text-[10px] font-semibold text-gold">
                        Claimed
                      </span>
                    )}
                    {row.featured && (
                      <span className="rounded-full bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                        Featured
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5 tabular-nums text-ink-2">
                    <span>{row.views30d} views</span>
                    <span className="font-semibold text-ink">
                      {row.clicks30d} clicks
                    </span>
                    <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-semibold text-accent">
                      {row.ctrPercent}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Boost Requests */}
        <section className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="font-display text-base font-semibold text-ink">
            Storefront Boost Requests
          </h2>
          <p className="mt-0.5 text-xs text-ink-2">
            Approve or reject incoming Telebirr / CBE boost requests submitted from the Merchant Portal.
          </p>

          {!data || data.boosts.length === 0 ? (
            <p className="mt-6 text-xs text-ink-3">
              No boost requests submitted yet. When you enable monetization, merchant requests appear here.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-line/70">
              {data.boosts.map((b) => (
                <div
                  key={b.boostId}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-ink">
                      @{b.channel} · {b.planLabel} ({b.amountETB.toLocaleString("en-US")} ETB)
                    </p>
                    <p className="text-[11px] text-ink-3">
                      {b.paymentMethod} · Ref: <code className="font-mono">{b.receiptRef}</code> · {b.durationDays}d
                    </p>
                  </div>

                  {b.status === "pending" ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyBoost === b.boostId}
                        onClick={() => void handleBoostAction(b.boostId, "approve")}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-accent px-2.5 text-[11px] font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-50"
                      >
                        <Check className="h-3 w-3" aria-hidden="true" />
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyBoost === b.boostId}
                        onClick={() => void handleBoostAction(b.boostId, "reject")}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-danger/30 bg-danger-soft px-2.5 text-[11px] font-semibold text-danger disabled:opacity-50"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                        Reject
                      </button>
                    </div>
                  ) : (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        b.status === "approved"
                          ? "bg-accent-soft text-accent"
                          : "bg-danger-soft text-danger"
                      }`}
                    >
                      {b.status}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Security Audit Log Table (Mission 12 & 27) */}
      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-ink">
              Security Audit Log (<code className="rounded bg-surface-2 px-1 text-xs">admin_logs</code>)
            </h2>
            <p className="mt-0.5 text-xs text-ink-2">
              Immutable trail of admin logins, shop status updates, discovery approvals/blocks, and moderation actions.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-3"
              aria-hidden="true"
            />
            <input
              type="search"
              value={auditQuery}
              onChange={(e) => setAuditQuery(e.target.value)}
              placeholder="Filter logs by action or @shop…"
              className="min-h-9 w-full rounded-xl border border-line bg-surface-2 pl-8 pr-3 text-xs text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-surface-2 text-[11px] font-semibold text-ink-3">
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-3 py-2.5">Action</th>
                <th className="px-3 py-2.5">Target</th>
                <th className="px-3 py-2.5">Details</th>
                <th className="px-3 py-2.5">IP (Masked)</th>
                <th className="px-4 py-2.5 text-right">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-ink-3">
                    No audit log entries recorded yet.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-surface-2/40">
                    <td className="px-4 py-2.5 tabular-nums text-ink-2">
                      {new Date(log.createdAt).toLocaleString("en-US", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] font-semibold text-ink">
                      {log.action}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-ink">
                      {log.target ?? "—"}
                    </td>
                    <td className="max-w-[260px] truncate px-3 py-2.5 text-ink-2">
                      {log.details ?? "—"}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-ink-3">
                      {log.ipMasked}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          log.outcome === "ok"
                            ? "bg-accent-soft text-accent"
                            : "bg-danger-soft text-danger"
                        }`}
                      >
                        {log.outcome}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
