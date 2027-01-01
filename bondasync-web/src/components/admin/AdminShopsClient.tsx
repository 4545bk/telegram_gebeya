"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  ExternalLink,
  KeyRound,
  Loader2,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Star,
  Store,
  Zap,
} from "lucide-react";

interface ShopDirectoryRow {
  channel: string;
  name: string;
  location: string | null;
  isActive: boolean;
  claimed: boolean;
  featured: boolean;
  botConnected: boolean;
  syncTier: "hot" | "warm" | "cold";
  healthStatus: string;
  consecutiveFailures: number;
  backoffUntil: string | null;
  lastError: string | null;
  lastSyncedAt: string | null;
  lastActiveAt: string | null;
  totalProducts: number;
  availableProducts: number;
  trustScore: number;
  trustTier: string;
  claimRequestedAt: string | null;
  claimContact: string | null;
}

type FilterPill =
  | "all"
  | "hot"
  | "warm"
  | "cold"
  | "claimed"
  | "featured"
  | "failing"
  | "paused";

type SortKey = "available" | "trust" | "recent" | "failures";

export function AdminShopsClient() {
  const [shops, setShops] = useState<ShopDirectoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterPill>("all");
  const [sortBy, setSortBy] = useState<SortKey>("available");

  const [newChannel, setNewChannel] = useState("");
  const [newFeatured, setNewFeatured] = useState(false);
  const [addBusy, setAddBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [mutatingShop, setMutatingShop] = useState<string | null>(null);
  const [magicLink, setMagicLink] = useState<{
    channel: string;
    url: string;
    copied: boolean;
  } | null>(null);

  const loadShops = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/shops", { cache: "no-store" });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error ?? `HTTP ${res.status}`);
      }
      const data = (await res.json()) as { shops: ShopDirectoryRow[] };
      setShops(data.shops ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load shops.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadShops();
  }, [loadShops]);

  const counts = useMemo(() => {
    return {
      all: shops.length,
      hot: shops.filter((s) => s.syncTier === "hot").length,
      warm: shops.filter((s) => s.syncTier === "warm").length,
      cold: shops.filter((s) => s.syncTier === "cold").length,
      claimed: shops.filter((s) => s.claimed).length,
      featured: shops.filter((s) => s.featured).length,
      failing: shops.filter(
        (s) => s.consecutiveFailures > 0 || s.healthStatus !== "healthy"
      ).length,
      paused: shops.filter((s) => !s.isActive).length,
    };
  }, [shops]);

  const visibleShops = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^@+/, "");
    return shops
      .filter((s) => {
        if (filter === "hot" && s.syncTier !== "hot") return false;
        if (filter === "warm" && s.syncTier !== "warm") return false;
        if (filter === "cold" && s.syncTier !== "cold") return false;
        if (filter === "claimed" && !s.claimed) return false;
        if (filter === "featured" && !s.featured) return false;
        if (
          filter === "failing" &&
          s.consecutiveFailures === 0 &&
          s.healthStatus === "healthy"
        ) {
          return false;
        }
        if (filter === "paused" && s.isActive) return false;

        if (q) {
          const hay = `${s.channel} ${s.name} ${s.location ?? ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "trust") {
          return b.trustScore - a.trustScore || b.availableProducts - a.availableProducts;
        }
        if (sortBy === "recent") {
          const ta = a.lastActiveAt ? Date.parse(a.lastActiveAt) : 0;
          const tb = b.lastActiveAt ? Date.parse(b.lastActiveAt) : 0;
          return tb - ta;
        }
        if (sortBy === "failures") {
          return b.consecutiveFailures - a.consecutiveFailures;
        }
        return b.availableProducts - a.availableProducts;
      });
  }, [shops, query, filter, sortBy]);

  const handleAddShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChannel.trim() || addBusy) return;
    setAddBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/shops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: newChannel.trim(),
          featured: newFeatured,
          syncTier: "hot",
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        channel?: string;
        error?: string;
      };
      if (!res.ok) {
        setFeedback(json.error ?? "Failed to add channel.");
        return;
      }
      setNewChannel("");
      setNewFeatured(false);
      setFeedback(`Added @${json.channel} (Hot tier). It will sync on the next 15m run.`);
      await loadShops();
    } finally {
      setAddBusy(false);
    }
  };

  const patchShop = async (
    channel: string,
    payload: Record<string, boolean | string>
  ) => {
    setMutatingShop(channel);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/shops/${encodeURIComponent(channel)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        await loadShops();
      }
    } finally {
      setMutatingShop(null);
    }
  };

  const generateMagicLink = async (channel: string) => {
    setMutatingShop(channel);
    try {
      const res = await fetch(
        `/api/admin/shops/${encodeURIComponent(channel)}/magic-link`,
        { method: "POST" }
      );
      const data = (await res.json().catch(() => ({}))) as { loginUrl?: string };
      if (res.ok && data.loginUrl) {
        let copied = false;
        try {
          await navigator.clipboard.writeText(data.loginUrl);
          copied = true;
        } catch {
          copied = false;
        }
        setMagicLink({ channel, url: data.loginUrl, copied });
      }
    } finally {
      setMutatingShop(null);
    }
  };

  const replayShop = async (channel: string) => {
    setMutatingShop(channel);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/dead-letters/replay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel }),
      });
      if (res.ok) {
        setFeedback(`Queued @${channel} for priority dead-letter replay.`);
        await loadShops();
      }
    } finally {
      setMutatingShop(null);
    }
  };

  const pills: Array<{ id: FilterPill; label: string; count: number }> = [
    { id: "all", label: "All", count: counts.all },
    { id: "hot", label: "Hot (15m)", count: counts.hot },
    { id: "warm", label: "Warm (1h)", count: counts.warm },
    { id: "cold", label: "Cold", count: counts.cold },
    { id: "claimed", label: "Claimed", count: counts.claimed },
    { id: "featured", label: "Featured", count: counts.featured },
    { id: "failing", label: "Failing / Cooldown", count: counts.failing },
    { id: "paused", label: "Paused", count: counts.paused },
  ];

  return (
    <main id="main-content" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-accent">Supply Directory</p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Shops &amp; Telegram Channels
          </h1>
          <p className="mt-1 text-xs text-ink-2">
            Manage sync tiers, verified badges, merchant magic links, and health across{" "}
            <strong className="font-semibold text-ink tabular-nums">{shops.length}</strong>{" "}
            indexed channels.
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void loadShops()}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {/* Add Channel Strip */}
      <form
        onSubmit={(e) => void handleAddShop(e)}
        className="mb-5 flex flex-wrap items-center gap-2.5 rounded-2xl border border-line bg-surface p-3.5"
      >
        <div className="relative min-w-[220px] flex-1">
          <Store
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3"
            aria-hidden="true"
          />
          <input
            type="text"
            value={newChannel}
            onChange={(e) => setNewChannel(e.target.value)}
            placeholder="Add public channel (@addisphones or https://t.me/...)"
            className="min-h-10 w-full rounded-xl border border-line bg-surface-2 pl-9 pr-3 text-xs text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface focus:outline-none"
          />
        </div>
        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-2">
          <input
            type="checkbox"
            checked={newFeatured}
            onChange={(e) => setNewFeatured(e.target.checked)}
            className="h-4 w-4 rounded border-line accent-accent"
          />
          Featured
        </label>
        <button
          type="submit"
          disabled={addBusy || !newChannel.trim()}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {addBusy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          Add Hot Channel
        </button>
      </form>

      {feedback && (
        <div className="mb-4 rounded-xl border border-accent/30 bg-accent-soft px-4 py-2.5 text-xs font-medium text-accent">
          {feedback}
        </div>
      )}

      {magicLink && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gold/40 bg-gold-soft px-4 py-2.5 text-xs text-ink">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              15-minute Merchant Magic Link for @{magicLink.channel}{" "}
              {magicLink.copied ? "(copied to clipboard)" : ""}
            </p>
            <p className="mt-0.5 truncate font-mono text-[11px] text-ink-2">
              {magicLink.url}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMagicLink(null)}
            className="rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink"
          >
            Dismiss
          </button>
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

      {/* Search + Sort + Filter Pills */}
      <div className="mb-4 space-y-3 rounded-2xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by @handle, name, or city…"
              className="min-h-10 w-full rounded-xl border border-line bg-surface-2 pl-9 pr-3 text-xs text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface focus:outline-none"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            aria-label="Sort shops"
            className="min-h-10 rounded-xl border border-line bg-surface-2 px-3 text-xs font-medium text-ink focus:border-accent focus:outline-none"
          >
            <option value="available">Sort: Most live listings</option>
            <option value="trust">Sort: Highest trust score</option>
            <option value="recent">Sort: Recently active</option>
            <option value="failures">Sort: Most sync failures</option>
          </select>
        </div>

        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {pills.map((p) => {
            const active = filter === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setFilter(p.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "border-accent bg-accent text-accent-ink"
                    : "border-line bg-surface-2 text-ink-2 hover:text-ink"
                }`}
              >
                <span>{p.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] tabular-nums ${
                    active ? "bg-accent-ink/20 text-accent-ink" : "bg-surface text-ink-3"
                  }`}
                >
                  {p.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Shops Table */}
      <div className="overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-surface-2 text-[11px] font-semibold uppercase tracking-wide text-ink-3">
                <th className="px-4 py-3">Channel</th>
                <th className="px-3 py-3">Stock</th>
                <th className="px-3 py-3">Trust</th>
                <th className="px-3 py-3">Sync Tier</th>
                <th className="px-3 py-3">Health</th>
                <th className="px-4 py-3 text-right">Operator Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {loading && shops.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-ink-3">
                    Loading Ethiopian shop directory…
                  </td>
                </tr>
              ) : visibleShops.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-ink-3">
                    No channels match this filter.
                  </td>
                </tr>
              ) : (
                visibleShops.map((shop) => {
                  const busy = mutatingShop === shop.channel;
                  const unhealthy =
                    shop.consecutiveFailures > 0 || shop.healthStatus !== "healthy";
                  return (
                    <tr
                      key={shop.channel}
                      className={`transition-colors hover:bg-surface-2/50 ${
                        !shop.isActive ? "opacity-60" : ""
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link
                            href={`/s/${encodeURIComponent(shop.channel)}`}
                            target="_blank"
                            className="font-semibold text-ink hover:text-accent"
                          >
                            @{shop.channel}
                          </Link>
                          {shop.claimed && (
                            <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[10px] font-semibold text-gold">
                              Claimed
                            </span>
                          )}
                          {shop.botConnected && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent">
                              <Zap className="h-2.5 w-2.5" aria-hidden="true" />
                              Bot
                            </span>
                          )}
                          {!shop.isActive && (
                            <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-semibold text-danger">
                              Paused
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-ink-3">
                          {shop.name}
                          {shop.location ? ` · ${shop.location}` : ""}
                        </p>
                      </td>

                      <td className="px-3 py-3 tabular-nums">
                        <span className="font-semibold text-ink">
                          {shop.availableProducts}
                        </span>
                        <span className="text-ink-3"> / {shop.totalProducts}</span>
                      </td>

                      <td className="px-3 py-3 tabular-nums">
                        <span className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-ink">
                          <ShieldCheck className="h-3 w-3 text-accent" aria-hidden="true" />
                          {shop.trustScore}
                        </span>
                      </td>

                      <td className="px-3 py-3">
                        <select
                          aria-label={`Sync tier for @${shop.channel}`}
                          value={shop.syncTier}
                          disabled={busy}
                          onChange={(e) =>
                            void patchShop(shop.channel, { syncTier: e.target.value })
                          }
                          className="rounded-lg border border-line bg-surface-2 px-2 py-1 text-[11px] font-semibold text-ink focus:border-accent focus:outline-none"
                        >
                          <option value="hot">Hot (15m)</option>
                          <option value="warm">Warm (1h)</option>
                          <option value="cold">Cold</option>
                        </select>
                      </td>

                      <td className="px-3 py-3">
                        {unhealthy ? (
                          <div className="text-danger">
                            <span className="inline-flex items-center gap-1 font-semibold">
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                              {shop.consecutiveFailures} fail
                            </span>
                            {shop.lastError && (
                              <p className="max-w-[160px] truncate text-[10px] text-ink-3">
                                {shop.lastError}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-accent">
                            <Check className="h-3 w-3" aria-hidden="true" />
                            Healthy
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            title={shop.featured ? "Remove Featured" : "Mark Featured"}
                            onClick={() =>
                              void patchShop(shop.channel, { featured: !shop.featured })
                            }
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                              shop.featured
                                ? "border-gold/50 bg-gold-soft text-gold"
                                : "border-line bg-surface-2 text-ink-3 hover:text-ink"
                            }`}
                          >
                            <Star
                              className={`h-3.5 w-3.5 ${shop.featured ? "fill-current" : ""}`}
                              aria-hidden="true"
                            />
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            title={shop.isActive ? "Pause channel" : "Activate channel"}
                            onClick={() =>
                              void patchShop(shop.channel, { isActive: !shop.isActive })
                            }
                            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
                              shop.isActive
                                ? "border-line bg-surface-2 text-ink-2 hover:border-danger hover:text-danger"
                                : "border-accent/40 bg-accent-soft text-accent"
                            }`}
                          >
                            {shop.isActive ? (
                              <>
                                <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                Pause
                              </>
                            ) : (
                              <>
                                <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                Resume
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            title="Generate 15m Merchant Magic Login Link"
                            onClick={() => void generateMagicLink(shop.channel)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface-2 text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
                          >
                            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>

                          {unhealthy && (
                            <button
                              type="button"
                              disabled={busy}
                              title="Queue priority dead-letter replay"
                              onClick={() => void replayShop(shop.channel)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gold/40 bg-gold-soft text-gold transition-colors hover:bg-gold hover:text-accent-ink"
                            >
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}

                          <Link
                            href={`/s/${encodeURIComponent(shop.channel)}`}
                            target="_blank"
                            title="Open live storefront"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface-2 text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
