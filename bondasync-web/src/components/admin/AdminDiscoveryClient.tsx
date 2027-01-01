"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Ban,
  CheckCircle2,
  Compass,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Undo2,
} from "lucide-react";

interface DiscoveredCandidate {
  channel: string;
  name: string;
  bio: string | null;
  subscribersRaw: string | null;
  sector: string;
  qualityScore: number;
  commercePosts: number;
  photoPosts: number;
  totalPosts: number;
  ethiopianSignal: boolean;
  referencedBy: string[];
  alreadyLive: boolean;
  autoPromotedAt: string | null;
  discoveredAt: string | null;
}

interface BlockedChannelRow {
  channel: string;
  reason: string;
  blockedAt: string | null;
}

type QueueTab = "pending" | "live" | "blocked";

export function AdminDiscoveryClient() {
  const [candidates, setCandidates] = useState<DiscoveredCandidate[]>([]);
  const [blocked, setBlocked] = useState<BlockedChannelRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<QueueTab>("pending");
  const [sectorFilter, setSectorFilter] = useState("all");
  const [busyHandle, setBusyHandle] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [manualBlockHandle, setManualBlockHandle] = useState("");
  const [manualBlockReason, setManualBlockReason] = useState("");

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/discovery", { cache: "no-store" });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error ?? `HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        candidates: DiscoveredCandidate[];
        blocked: BlockedChannelRow[];
      };
      setCandidates(data.candidates ?? []);
      setBlocked(data.blocked ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load queue.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const pendingList = useMemo(
    () => candidates.filter((c) => !c.alreadyLive),
    [candidates]
  );
  const liveList = useMemo(
    () => candidates.filter((c) => c.alreadyLive),
    [candidates]
  );

  const sectors = useMemo(() => {
    const set = new Set(candidates.map((c) => c.sector));
    return ["all", ...Array.from(set).sort()];
  }, [candidates]);

  const activeCandidates = useMemo(() => {
    const base = tab === "pending" ? pendingList : liveList;
    if (sectorFilter === "all") return base;
    return base.filter((c) => c.sector === sectorFilter);
  }, [tab, pendingList, liveList, sectorFilter]);

  const runAction = async (
    action: "approve" | "block" | "unblock",
    channel: string,
    reason?: string
  ) => {
    setBusyHandle(channel);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/discovery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, channel, reason }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFeedback(json.error ?? `Action failed (${res.status}).`);
        return;
      }
      setFeedback(
        action === "approve"
          ? `Approved @${channel} into live Hot tier & queued immediate sync.`
          : action === "block"
            ? `Permanently blocked @${channel} — daily discover.ts will never probe it again.`
            : `Removed @${channel} from permanent blocklist.`
      );
      await loadQueue();
    } finally {
      setBusyHandle(null);
    }
  };

  const handleManualBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualBlockHandle.trim()) return;
    await runAction(
      "block",
      manualBlockHandle.trim(),
      manualBlockReason.trim() || "Manual spam / betting block"
    );
    setManualBlockHandle("");
    setManualBlockReason("");
  };

  return (
    <main id="main-content" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-accent">Autonomous Supply Growth</p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Discovery Queue &amp; Blocklist
          </h1>
          <p className="mt-1 text-xs text-ink-2">
            Review channels mined by daily <code className="rounded bg-surface-2 px-1">discover.ts</code>,
            promote clean Ethiopian shops in 1 click, or permanently block spam/betting handles.
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void loadQueue()}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {feedback && (
        <div className="mb-4 rounded-xl border border-accent/30 bg-accent-soft px-4 py-2.5 text-xs font-medium text-accent">
          {feedback}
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

      {/* Tabs + Sector Filter */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "pending" as const, label: "Pending Queue", count: pendingList.length },
            { id: "live" as const, label: "Auto-Promoted / Live", count: liveList.length },
            { id: "blocked" as const, label: "Permanent Blocklist", count: blocked.length },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                tab === t.id
                  ? "border-accent bg-accent text-accent-ink"
                  : "border-line bg-surface-2 text-ink-2 hover:text-ink"
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`rounded-full px-1.5 text-[10px] tabular-nums ${
                  tab === t.id ? "bg-accent-ink/20 text-accent-ink" : "bg-surface text-ink-3"
                }`}
              >
                {t.count}
              </span>
            </button>
          ))}
        </div>

        {tab !== "blocked" && (
          <select
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
            aria-label="Filter candidates by sector"
            className="min-h-9 rounded-xl border border-line bg-surface-2 px-3 text-xs font-medium text-ink focus:border-accent focus:outline-none"
          >
            {sectors.map((sec) => (
              <option key={sec} value={sec}>
                {sec === "all" ? "All sectors" : sec.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        )}
      </div>

      {tab === "blocked" ? (
        <div className="space-y-4">
          <form
            onSubmit={(e) => void handleManualBlock(e)}
            className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-line bg-surface p-4"
          >
            <input
              type="text"
              value={manualBlockHandle}
              onChange={(e) => setManualBlockHandle(e.target.value)}
              placeholder="@spam_handle to permanently block"
              className="min-h-10 min-w-[200px] flex-1 rounded-xl border border-line bg-surface-2 px-3 text-xs text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
            />
            <input
              type="text"
              value={manualBlockReason}
              onChange={(e) => setManualBlockReason(e.target.value)}
              placeholder="Reason (optional, e.g. betting spam)"
              className="min-h-10 min-w-[200px] flex-1 rounded-xl border border-line bg-surface-2 px-3 text-xs text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              disabled={!manualBlockHandle.trim()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-danger px-4 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Ban className="h-3.5 w-3.5" aria-hidden="true" />
              Block Forever
            </button>
          </form>

          <div className="overflow-hidden rounded-2xl border border-line bg-surface">
            {blocked.length === 0 ? (
              <p className="px-4 py-12 text-center text-xs text-ink-3">
                No channels in the permanent blocklist yet.
              </p>
            ) : (
              <ul className="divide-y divide-line/70">
                {blocked.map((b) => (
                  <li
                    key={b.channel}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-ink">@{b.channel}</p>
                      <p className="text-[11px] text-ink-3">{b.reason}</p>
                    </div>
                    <button
                      type="button"
                      disabled={busyHandle === b.channel}
                      onClick={() => void runAction("unblock", b.channel)}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-line bg-surface-2 px-3 text-xs font-semibold text-ink hover:border-line-strong"
                    >
                      <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Unblock
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : activeCandidates.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-14 text-center">
          <Compass className="mx-auto h-7 w-7 text-ink-3" aria-hidden="true" />
          <p className="mt-2 font-display text-base font-semibold text-ink">
            {loading ? "Loading discovered channels…" : "No channels in this view yet"}
          </p>
          <p className="mt-1 text-xs text-ink-2">
            The daily 5:00 AM Addis GitHub Action automatically mines forwarded channels and populates this queue.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {activeCandidates.map((c) => {
            const busy = busyHandle === c.channel;
            return (
              <article
                key={c.channel}
                className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <a
                        href={`https://t.me/s/${c.channel}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-display text-base font-bold text-ink hover:text-accent"
                      >
                        @{c.channel}
                        <ExternalLink className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                      </a>
                      <p className="truncate text-xs text-ink-2">{c.name}</p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                      <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-ink-2">
                        {c.sector.replace(/_/g, " ")}
                      </span>
                      <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[10px] font-bold tabular-nums text-accent">
                        Score {c.qualityScore}
                      </span>
                    </div>
                  </div>

                  {c.bio && (
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-ink-2">
                      {c.bio}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-2 tabular-nums">
                    <span>
                      Photos: <strong className="text-ink">{c.photoPosts}/{c.totalPosts}</strong>
                    </span>
                    {c.subscribersRaw && (
                      <span>
                        Subs: <strong className="text-ink">{c.subscribersRaw}</strong>
                      </span>
                    )}
                    {c.ethiopianSignal && (
                      <span className="inline-flex items-center gap-0.5 font-semibold text-accent">
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        ET Signal
                      </span>
                    )}
                    {c.autoPromotedAt && (
                      <span className="inline-flex items-center gap-0.5 font-semibold text-gold">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Auto-promoted
                      </span>
                    )}
                  </div>

                  {c.referencedBy.length > 0 && (
                    <p className="mt-2 truncate text-[11px] text-ink-3">
                      Found via: {c.referencedBy.map((r) => `@${r}`).join(", ")}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-line/70 pt-3">
                  {!c.alreadyLive && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runAction("approve", c.channel)}
                      className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent px-3 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      Approve to Live
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runAction("block", c.channel, "Rejected in discovery review")
                    }
                    className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-danger/30 bg-danger-soft px-3 text-xs font-semibold text-danger transition-colors hover:bg-danger hover:text-accent-ink disabled:opacity-50"
                  >
                    <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                    Block Forever
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
