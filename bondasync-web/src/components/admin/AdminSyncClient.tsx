"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  ExternalLink,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
} from "lucide-react";

interface SyncJobRow {
  id: string;
  mode: string;
  startedAt: string | null;
  durationMs: number;
  channelsTargeted: number;
  channelsSkippedCooldown: number;
  fastPathParsed: number;
  geminiParsed: number;
  cachedReused: number;
  soldFlipped: number;
  webpUploadedCount: number;
  errorCount: number;
  errorsSample: string[];
}

interface SupplyMatrixRow {
  key: string;
  label: string;
  total: number;
  priority: "urgent" | "high" | "healthy";
  byCity: Record<string, number>;
}

interface SyncMonitorResponse {
  ok: boolean;
  cities: string[];
  supplyMatrix: SupplyMatrixRow[];
  jobs: SyncJobRow[];
  failingShops: Array<{
    channel: string;
    consecutiveFailures: number;
    healthStatus: string;
    lastError: string | null;
    backoffUntil: string | null;
  }>;
  queuedReplays: Array<{
    channel: string;
    priority: string;
    requestedAt: string | null;
  }>;
}

export function AdminSyncClient() {
  const [data, setData] = useState<SyncMonitorResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [replaying, setReplaying] = useState(false);
  const [triggering, setTriggering] = useState(false);
  const [manualUrl, setManualUrl] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadSync = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/sync", { cache: "no-store" });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error ?? `HTTP ${res.status}`);
      }
      setData((await res.json()) as SyncMonitorResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sync data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSync();
  }, [loadSync]);

  const replay = async (payload: { channel?: string; replayAll?: boolean }) => {
    setReplaying(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/dead-letters/replay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as {
        replayedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        setFeedback(json.error ?? "Replay failed.");
        return;
      }
      setFeedback(
        `Queued ${json.replayedCount ?? 0} channel(s) for high-priority replay on the next 15m sync.`
      );
      await loadSync();
    } finally {
      setReplaying(false);
    }
  };

  const triggerSyncNow = async (mode: "sync" | "hot-sync" = "sync") => {
    setTriggering(true);
    setFeedback(null);
    setManualUrl(null);
    try {
      const res = await fetch("/api/admin/sync/trigger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        needsManualTrigger?: boolean;
        manualUrl?: string;
        actionsUrl?: string;
        message?: string;
        error?: string;
      };
      if (json.ok) {
        setFeedback(
          json.message ?? "Dispatched GitHub Actions sync! Refresh in ~90s."
        );
        if (json.actionsUrl) setManualUrl(json.actionsUrl);
      } else if (json.needsManualTrigger && json.manualUrl) {
        setManualUrl(json.manualUrl);
        setFeedback(
          "Click 'Open GitHub Actions' below → Run workflow (or add GITHUB_WORKFLOW_TOKEN in Vercel for 1-click API dispatch)."
        );
        window.open(json.manualUrl, "_blank", "noopener,noreferrer");
      } else {
        setFeedback(json.error ?? "Could not trigger workflow.");
        if (json.manualUrl) setManualUrl(json.manualUrl);
      }
    } finally {
      setTriggering(false);
    }
  };

  const totalFastPath = (data?.jobs ?? []).reduce((s, j) => s + j.fastPathParsed, 0);
  const totalGemini = (data?.jobs ?? []).reduce((s, j) => s + j.geminiParsed, 0);
  const fastPathPct =
    totalFastPath + totalGemini > 0
      ? Math.round((totalFastPath / (totalFastPath + totalGemini)) * 100)
      : 0;
  const avgSec =
    data && data.jobs.length > 0
      ? Math.round(
          data.jobs.reduce((s, j) => s + j.durationMs, 0) / data.jobs.length / 1000
        )
      : 0;

  return (
    <main id="main-content" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-accent">Data Ingestion &amp; Supply Gaps</p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            15-Min Pipeline &amp; Supply Heatmap
          </h1>
          <p className="mt-1 text-xs text-ink-2">
            Monitor GitHub Actions Bun worker runs, Fast-Path vs Gemini cost savings, dead-letter replays, and live Ethiopian city supply gaps.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={triggering}
            onClick={() => void triggerSyncNow("sync")}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-50"
          >
            {triggering ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Trigger Sync Now
          </button>
          {data && data.failingShops.length > 0 && (
            <button
              type="button"
              disabled={replaying}
              onClick={() => void replay({ replayAll: true })}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-gold/40 bg-gold-soft px-3.5 text-xs font-semibold text-gold hover:bg-gold hover:text-accent-ink disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Replay {data.failingShops.length} Failing
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadSync()}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink hover:border-line-strong"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {feedback && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent-soft px-4 py-2.5 text-xs font-medium text-accent">
          <span>{feedback}</span>
          {manualUrl && (
            <a
              href={manualUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold underline"
            >
              Open GitHub Actions
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-xs font-medium text-danger"
        >
          {error}
        </div>
      )}

      {/* Pipeline KPIs */}
      <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
            <Cpu className="h-4 w-4 text-accent" aria-hidden="true" />
            Fast-Path Zero-Cost Ratio
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-ink">
            {fastPathPct}%
          </p>
          <p className="mt-0.5 text-[11px] text-ink-3 tabular-nums">
            {totalFastPath} regex · {totalGemini} Gemini (last 25 runs)
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
            <Clock className="h-4 w-4 text-accent" aria-hidden="true" />
            Avg Run Duration
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-ink">
            {avgSec}s
          </p>
          <p className="mt-0.5 text-[11px] text-ink-3">
            Hot every 15m · Full hourly
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
            <AlertTriangle className="h-4 w-4 text-gold" aria-hidden="true" />
            Failing / Cooldown
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-ink">
            {data?.failingShops.length ?? 0}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-3">
            {data?.queuedReplays.length ?? 0} queued for priority replay
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
            <Activity className="h-4 w-4 text-accent" aria-hidden="true" />
            Urgent Supply Gaps
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-danger">
            {(data?.supplyMatrix ?? []).filter((r) => r.priority === "urgent").length}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-3">
            Sectors under 25 live items
          </p>
        </div>
      </section>

      {/* Live Category × Ethiopian City Supply Gap Matrix (Mission 21) */}
      <section className="mb-6 overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-display text-base font-semibold text-ink">
            Live Category × Ethiopian City Supply Gap Matrix
          </h2>
          <p className="mt-0.5 text-xs text-ink-2">
            Automatically sorted from lowest to highest stock — red/gold cells show exact Ethiopian channels to recruit next.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-surface-2 text-[11px] font-semibold text-ink-3">
                <th className="px-4 py-2.5">Category / Sector</th>
                <th className="px-3 py-2.5">Total Live</th>
                <th className="px-3 py-2.5">Status</th>
                {(data?.cities ?? []).map((city) => (
                  <th key={city} className="px-2.5 py-2.5 text-center">
                    {city.replace("Addis Ababa", "Addis")}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {(data?.supplyMatrix ?? []).map((row) => (
                <tr key={row.key} className="hover:bg-surface-2/40">
                  <td className="px-4 py-2.5 font-semibold text-ink">
                    {row.label}
                  </td>
                  <td className="px-3 py-2.5 font-bold tabular-nums text-ink">
                    {row.total.toLocaleString("en-US")}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        row.priority === "urgent"
                          ? "bg-danger-soft text-danger"
                          : row.priority === "high"
                            ? "bg-gold-soft text-gold"
                            : "bg-accent-soft text-accent"
                      }`}
                    >
                      {row.priority}
                    </span>
                  </td>
                  {(data?.cities ?? []).map((city) => {
                    const count = row.byCity[city] ?? 0;
                    return (
                      <td key={city} className="px-2 py-2 text-center tabular-nums">
                        <span
                          className={`inline-block min-w-8 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                            count === 0
                              ? "bg-surface-2 text-ink-3"
                              : count < 10
                                ? "bg-gold-soft text-gold"
                                : "bg-accent-soft text-accent"
                          }`}
                        >
                          {count}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent Sync Jobs Log */}
      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-display text-base font-semibold text-ink">
            Recent Ingest Worker Runs (Last 25)
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-surface-2 text-[11px] font-semibold text-ink-3">
                <th className="px-4 py-2.5">Run / Time</th>
                <th className="px-3 py-2.5">Channels</th>
                <th className="px-3 py-2.5">Fast-Path / AI</th>
                <th className="px-3 py-2.5">R2 WebP</th>
                <th className="px-3 py-2.5">Sold Flips</th>
                <th className="px-3 py-2.5">Duration</th>
                <th className="px-4 py-2.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {(data?.jobs ?? []).map((job) => (
                <tr key={job.id} className="hover:bg-surface-2/40">
                  <td className="px-4 py-2.5">
                    <p className="font-semibold uppercase text-ink">{job.mode}</p>
                    <p className="text-[11px] text-ink-3">
                      {job.startedAt
                        ? new Date(job.startedAt).toLocaleString("en-US", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })
                        : "—"}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 tabular-nums text-ink">
                    {job.channelsTargeted}
                    {job.channelsSkippedCooldown > 0 && (
                      <span className="text-ink-3">
                        {" "}
                        (-{job.channelsSkippedCooldown} cd)
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums text-ink-2">
                    <strong className="text-ink">{job.fastPathParsed}</strong> /{" "}
                    {job.geminiParsed} AI
                  </td>
                  <td className="px-3 py-2.5 tabular-nums text-ink">
                    {job.webpUploadedCount}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums text-ink">
                    {job.soldFlipped}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums text-ink-2">
                    {Math.round(job.durationMs / 1000)}s
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {job.errorCount > 0 ? (
                      <span
                        title={job.errorsSample.join(" | ")}
                        className="inline-flex items-center gap-1 rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger tabular-nums"
                      >
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        {job.errorCount} err
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Clean
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
