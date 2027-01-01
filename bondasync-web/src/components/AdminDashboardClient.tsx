"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  Compass,
  ExternalLink,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { AdminNavBar } from "./AdminNavBar";

interface AdminShopRow {
  channel: string;
  name: string;
  isActive: boolean;
  claimed: boolean;
  featured: boolean;
  botConnected: boolean;
  claimContact: string | null;
  claimRequestedAt: string | null;
  healthStatus: string;
  consecutiveFailures: number;
  backoffUntil: string | null;
  lastError: string | null;
  lastSyncedAt: string | null;
  totalProducts: number;
  availableProducts: number;
}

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
}

interface DiscoveredChannelRow {
  channel: string;
  name: string;
  subscribersRaw: string | null;
  commerceScore: number;
  commercePosts: number;
  totalPosts: number;
}

interface PendingBoostRow {
  boostId: string;
  channel: string;
  planLabel: string;
  amountETB: number;
  durationDays: number;
  paymentMethod: string;
  receiptRef: string;
  note: string | null;
  createdAt: string | null;
}

interface FlaggedListingRow {
  channel: string;
  messageId: number;
  title: string;
  priceETB: number | null;
  scamReports: number;
  underReview: boolean;
  lastScamReportAt: string | null;
}

interface AdminOverview {
  shops: AdminShopRow[];
  pendingClaims: AdminShopRow[];
  pendingBoosts?: PendingBoostRow[];
  flaggedListings?: FlaggedListingRow[];
  recentSyncJobs: SyncJobRow[];
  discoveredChannels?: DiscoveredChannelRow[];
  analytics7d: {
    shopViews: number;
    productViews: number;
    telegramClicks: number;
  };
  kpis?: {
    totalLiveListings: number;
    activeShops: number;
    totalShops: number;
    newListings24h: number;
    views24h: number;
    clicks24h: number;
    ctr24hPercent: number;
    openScamReports: number;
    pendingDiscoveries: number;
    cooldownShops: number;
  };
  daily7d?: Array<{ date: string; views: number; clicks: number }>;
}

interface DeepHealthSnapshot {
  status: "healthy" | "degraded" | "down";
  totalCheckMs: number;
  mongo: { connected: boolean; latencyMs: number | null };
  r2: { configured: boolean; reachable: boolean | null; latencyMs: number | null };
  cache: { mode: string };
  catalog: {
    activeShops: number;
    indexedListings: number;
    failingChannels: number;
    queuedReplays: number;
  };
  worker: {
    lastJobMode: string | null;
    workerLagMinutes: number | null;
    lastJobErrorCount: number;
  };
}

interface AdminDashboardClientProps {
  configured: boolean;
  initialAuthenticated: boolean;
}

export function AdminDashboardClient({
  configured,
  initialAuthenticated,
}: AdminDashboardClientProps) {
  const router = useRouter();
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [password, setPassword] = useState("");
  const [otpChallenge, setOtpChallenge] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [deepHealth, setDeepHealth] = useState<DeepHealthSnapshot | null>(null);
  const [replayFeedback, setReplayFeedback] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [newChannel, setNewChannel] = useState("");
  const [newFeatured, setNewFeatured] = useState(false);
  const [addBusy, setAddBusy] = useState(false);
  const [addFeedback, setAddFeedback] = useState<string | null>(null);

  const [mutatingShop, setMutatingShop] = useState<string | null>(null);
  const [moderatingKey, setModeratingKey] = useState<string | null>(null);
  const [webhookBusy, setWebhookBusy] = useState(false);
  const [webhookFeedback, setWebhookFeedback] = useState<string | null>(null);
  const [shopFilter, setShopFilter] = useState("");
  const [magicLinkInfo, setMagicLinkInfo] = useState<{
    channel: string;
    url: string;
    copied: boolean;
  } | null>(null);

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }
      const data = (await res.json()) as AdminOverview;
      setOverview(data);

      fetch("/api/health/deep", { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<DeepHealthSnapshot>) : null))
        .then((h) => {
          if (h) setDeepHealth(h);
        })
        .catch(() => undefined);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authenticated) {
      void fetchOverview();
    }
  }, [authenticated, fetchOverview]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const payload = otpChallenge
        ? { challengeToken: otpChallenge, otp: otpCode }
        : { password };
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        requiresOtp?: boolean;
        challengeToken?: string;
        error?: string;
      };
      if (data.requiresOtp && data.challengeToken) {
        setOtpChallenge(data.challengeToken);
        setOtpCode("");
        return;
      }
      if (!res.ok || !data.ok) {
        setAuthError(data.error ?? "Invalid credentials.");
        return;
      }
      setPassword("");
      setOtpChallenge(null);
      setOtpCode("");
      setAuthenticated(true);
      router.refresh();
    } catch {
      setAuthError("Network error while signing in.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/auth", { method: "DELETE" });
    setAuthenticated(false);
    setOverview(null);
    router.refresh();
  };

  const handleAddChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddFeedback(null);
    if (!newChannel.trim()) return;
    setAddBusy(true);
    try {
      const res = await fetch("/api/admin/shops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: newChannel.trim(),
          featured: newFeatured,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        channel?: string;
        error?: string;
      };
      if (!res.ok) {
        setAddFeedback(data.error ?? "Could not add channel.");
        return;
      }
      setNewChannel("");
      setNewFeatured(false);
      setAddFeedback(
        `Added @${data.channel} to MongoDB. It will sync automatically on the next ingest run.`
      );
      await fetchOverview();
    } finally {
      setAddBusy(false);
    }
  };

  const patchShop = async (
    channel: string,
    payload: Record<string, boolean>
  ) => {
    setMutatingShop(channel);
    try {
      const res = await fetch(`/api/admin/shops/${encodeURIComponent(channel)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        await fetchOverview();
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
      const data = (await res.json().catch(() => ({}))) as {
        loginUrl?: string;
      };
      if (res.ok && data.loginUrl) {
        let copied = false;
        try {
          await navigator.clipboard.writeText(data.loginUrl);
          copied = true;
        } catch {
          copied = false;
        }
        setMagicLinkInfo({ channel, url: data.loginUrl, copied });
      }
    } finally {
      setMutatingShop(null);
    }
  };

  const replayDeadLetters = async (payload: { channel?: string; replayAll?: boolean }) => {
    setMutatingShop(payload.channel ?? "__replay_all__");
    setReplayFeedback(null);
    try {
      const res = await fetch("/api/admin/dead-letters/replay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        replayedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        setReplayFeedback(data.error ?? "Replay failed.");
        return;
      }
      setReplayFeedback(
        `Replayed ${data.replayedCount ?? 0} channel(s) and prioritized them in the next sync queue.`
      );
      await fetchOverview();
    } finally {
      setMutatingShop(null);
    }
  };

  if (!configured) {
    return (
      <main id="main-content" className="mx-auto max-w-lg px-4 py-16">
        <div className="rounded-3xl border border-line bg-surface p-6 text-sm sm:p-8">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gold-soft text-gold">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-semibold text-ink">
            Admin password not set
          </h1>
          <p className="mt-2 leading-relaxed text-ink-2">
            Add <code className="rounded bg-surface-2 px-1.5 py-0.5 font-semibold text-ink">ADMIN_PASSWORD</code>{" "}
            (minimum 6 characters) to{" "}
            <code className="rounded bg-surface-2 px-1.5 py-0.5 font-semibold text-ink">.env.local</code>{" "}
            and your Vercel Environment Variables, then restart/redeploy to unlock the HuluTera Ops Dashboard.
          </p>
        </div>
      </main>
    );
  }

  if (!authenticated) {
    return (
      <main id="main-content" className="mx-auto max-w-md px-4 py-16">
        <form
          onSubmit={(e) => void handleLogin(e)}
          className="rounded-3xl border border-line bg-surface p-6 sm:p-8"
        >
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft text-accent">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-semibold text-ink">
            HuluTera Ops
          </h1>
          <p className="mt-1 text-sm text-ink-2">
            Sign in to verify merchant claims, monitor sync health, and add channels.
          </p>

          <div className="mt-5">
            {otpChallenge ? (
              <>
                <label
                  htmlFor="admin-otp"
                  className="block text-xs font-semibold text-ink"
                >
                  6-Digit Telegram Security Code
                </label>
                <p className="mt-0.5 text-[11px] text-ink-3">
                  Enter the 6-digit code sent to your Admin Telegram chat.
                </p>
                <input
                  id="admin-otp"
                  name="otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-center font-mono text-base font-bold tracking-[0.35em] text-ink focus:border-accent focus:bg-surface"
                />
              </>
            ) : (
              <>
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-semibold text-ink"
                >
                  Admin password
                </label>
                <input
                  id="admin-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink focus:border-accent focus:bg-surface"
                />
              </>
            )}
          </div>

          {authError && (
            <p role="alert" className="mt-3 text-xs font-semibold text-danger">
              {authError}
            </p>
          )}

          <button
            type="submit"
            disabled={authBusy}
            className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {authBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Sign in to Ops Dashboard
          </button>
        </form>
      </main>
    );
  }

  const shops = overview?.shops ?? [];
  const activeCount = shops.filter((s) => s.isActive).length;
  const unhealthyCount = shops.filter((s) => s.consecutiveFailures > 0).length;
  const filteredShops = shopFilter.trim()
    ? shops.filter(
        (s) =>
          s.channel.includes(shopFilter.trim().toLowerCase()) ||
          s.name.toLowerCase().includes(shopFilter.trim().toLowerCase())
      )
    : shops;

  return (
    <main id="main-content" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-accent">Operations</p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            HuluTera Admin
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void fetchOverview()}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink-2 transition-colors hover:border-danger hover:text-danger"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>

      <AdminNavBar active="overview" />

      {/* Plain-English "Today" Executive Briefing (What happened, Why it matters, 1-click Act) */}
      {overview?.kpis && (
        <section
          aria-label="Today's plain-English briefing"
          className="mb-6 rounded-2xl border border-line bg-surface p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-bold text-accent">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>Today&apos;s Briefing</span>
              </div>
              <p className="text-sm leading-relaxed text-ink">
                <strong className="font-semibold">What happened:</strong>{" "}
                Buyers viewed{" "}
                <strong className="tabular-nums">
                  {overview.kpis.views24h.toLocaleString("en-US")}
                </strong>{" "}
                pages and tapped through to Telegram sellers{" "}
                <strong className="tabular-nums">
                  {overview.kpis.clicks24h.toLocaleString("en-US")} times
                </strong>{" "}
                ({overview.kpis.ctr24hPercent}% conversion) today, with{" "}
                <strong className="tabular-nums">
                  +{overview.kpis.newListings24h.toLocaleString("en-US")}
                </strong>{" "}
                new items synced across{" "}
                <strong className="tabular-nums">{overview.kpis.activeShops}</strong>{" "}
                active shops.
              </p>
              <p className="text-xs leading-relaxed text-ink-2">
                <strong className="font-semibold text-ink">Why it matters:</strong>{" "}
                {overview.kpis.openScamReports > 0
                  ? `${overview.kpis.openScamReports} listing(s) have open buyer safety reports — removing bad actors fast protects TikTok launch trust.`
                  : (overview.pendingBoosts?.length ?? 0) > 0
                    ? `${overview.pendingBoosts?.length} paid merchant boost request(s) are waiting for receipt verification.`
                    : overview.kpis.pendingDiscoveries > 0
                      ? `${overview.kpis.pendingDiscoveries} newly discovered Ethiopian channels are ready to review so supply keeps growing daily.`
                      : "Catalog safety is clean right now — focus on claiming 20 active shops and posting daily Deal Posters."}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {overview.kpis.openScamReports > 0 && (
                <Link
                  href="/admin/listings"
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-danger px-3.5 text-xs font-semibold text-accent-ink hover:opacity-90"
                >
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  Review {overview.kpis.openScamReports} Report
                  {overview.kpis.openScamReports > 1 ? "s" : ""}
                </Link>
              )}
              {(overview.pendingBoosts?.length ?? 0) > 0 && (
                <Link
                  href="/admin/revenue"
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-gold px-3.5 text-xs font-semibold text-accent-ink hover:opacity-90"
                >
                  <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                  Verify {overview.pendingBoosts?.length} Boost
                </Link>
              )}
              {overview.kpis.pendingDiscoveries > 0 && (
                <Link
                  href="/admin/discovery"
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-semibold text-accent-ink hover:bg-accent-hover"
                >
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                  Review {overview.kpis.pendingDiscoveries} Channels
                </Link>
              )}
              <Link
                href="/admin/growth"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3.5 text-xs font-semibold text-ink hover:border-line-strong"
              >
                <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                Deal Posters
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Executive 24h KPI Pulse & 7-Day Activity Sparkline (Mission 13) */}
      {overview?.kpis && (
        <section
          aria-label="Executive 24-hour KPIs"
          className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-6"
        >
          <div className="rounded-2xl border border-line bg-surface p-3.5">
            <p className="text-[11px] font-medium text-ink-3">Live Listings</p>
            <p className="mt-1 font-display text-xl font-bold tabular-nums text-ink">
              {overview.kpis.totalLiveListings.toLocaleString("en-US")}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-accent tabular-nums">
              +{overview.kpis.newListings24h.toLocaleString("en-US")} last 24h
            </p>
          </div>

          <div className="rounded-2xl border border-line bg-surface p-3.5">
            <p className="text-[11px] font-medium text-ink-3">Active Shops</p>
            <p className="mt-1 font-display text-xl font-bold tabular-nums text-ink">
              {overview.kpis.activeShops}
              <span className="text-xs font-normal text-ink-3">
                /{overview.kpis.totalShops}
              </span>
            </p>
            <p
              className={`mt-0.5 text-[11px] font-medium tabular-nums ${
                overview.kpis.cooldownShops > 0 ? "text-gold" : "text-ink-3"
              }`}
            >
              {overview.kpis.cooldownShops} in cooldown
            </p>
          </div>

          <div className="rounded-2xl border border-line bg-surface p-3.5">
            <p className="text-[11px] font-medium text-ink-3">24h Views</p>
            <p className="mt-1 font-display text-xl font-bold tabular-nums text-ink">
              {overview.kpis.views24h.toLocaleString("en-US")}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-3">Product &amp; shop views</p>
          </div>

          <div className="rounded-2xl border border-line bg-surface p-3.5">
            <p className="text-[11px] font-medium text-ink-3">24h TG Clickouts</p>
            <p className="mt-1 font-display text-xl font-bold tabular-nums text-ink">
              {overview.kpis.clicks24h.toLocaleString("en-US")}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-accent tabular-nums">
              {overview.kpis.ctr24hPercent}% clickout CTR
            </p>
          </div>

          <Link
            href="/admin/discovery"
            className="rounded-2xl border border-line bg-surface p-3.5 transition-colors hover:border-line-strong"
          >
            <p className="text-[11px] font-medium text-ink-3">Discovery Queue</p>
            <p className="mt-1 font-display text-xl font-bold tabular-nums text-ink">
              {overview.kpis.pendingDiscoveries}
            </p>
            <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-accent">
              Review queue <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </p>
          </Link>

          <Link
            href="/admin/listings"
            className="rounded-2xl border border-line bg-surface p-3.5 transition-colors hover:border-line-strong"
          >
            <p className="text-[11px] font-medium text-ink-3">Open Reports</p>
            <p
              className={`mt-1 font-display text-xl font-bold tabular-nums ${
                overview.kpis.openScamReports > 0 ? "text-danger" : "text-ink"
              }`}
            >
              {overview.kpis.openScamReports}
            </p>
            <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-ink-2">
              Safety queue <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </p>
          </Link>
        </section>
      )}

      {/* Command Center Quick-Jump Modules + 7-Day Activity Sparkline */}
      <section
        aria-label="Command modules"
        className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-12"
      >
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:col-span-8">
          {[
            { href: "/admin/shops", label: "Shops Directory", sub: "Tiers & magic links", icon: Store },
            { href: "/admin/discovery", label: "Discovery Queue", sub: "Approve & blocklist", icon: Compass },
            { href: "/admin/listings", label: "Catalog Safety", sub: "Scam & bait guard", icon: ShieldAlert },
            { href: "/admin/sync", label: "Pipeline & Gaps", sub: "City × sector matrix", icon: Activity },
            { href: "/admin/analytics", label: "Demand & Geo", sub: "Zero-result goldmine", icon: BarChart3 },
            { href: "/admin/growth", label: "Growth Studio", sub: "Push & $0 deal cards", icon: Sparkles },
            { href: "/admin/seo", label: "Technical SEO", sub: "IndexNow & schema", icon: Globe },
            { href: "/admin/revenue", label: "Revenue & Audit", sub: "Boosts & admin logs", icon: Wallet },
          ].map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.href}
                href={mod.href}
                className="flex items-start gap-2.5 rounded-2xl border border-line bg-surface p-3 transition-colors hover:border-line-strong hover:bg-surface-2/60"
              >
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-ink">
                    {mod.label}
                  </span>
                  <span className="block truncate text-[10px] text-ink-3">
                    {mod.sub}
                  </span>
                </span>
              </Link>
            );
          })}
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4 lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-ink">7-Day Marketplace Pulse</p>
              <p className="text-[11px] text-ink-3">Views &amp; Telegram clickouts</p>
            </div>
            <Link
              href="/admin/analytics"
              className="text-[11px] font-semibold text-accent hover:underline"
            >
              Details →
            </Link>
          </div>
          {overview?.daily7d && overview.daily7d.length > 0 ? (
            <div className="mt-3 flex h-24 items-end gap-1.5">
              {(() => {
                const maxVal = Math.max(
                  1,
                  ...overview.daily7d.map((d) => d.views + d.clicks)
                );
                return overview.daily7d.map((day) => {
                  const total = day.views + day.clicks;
                  const pct = Math.max(8, Math.round((total / maxVal) * 100));
                  return (
                    <div
                      key={day.date}
                      className="flex flex-1 flex-col items-center gap-1"
                      title={`${day.date}: ${day.views} views · ${day.clicks} clicks`}
                    >
                      <div className="flex h-16 w-full items-end rounded-md bg-surface-2 p-0.5">
                        <div
                          className="w-full rounded-sm bg-accent transition-all"
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[9px] font-medium tabular-nums text-ink-3">
                        {day.date.slice(5)}
                      </span>
                    </div>
                  );
                });
              })()}
            </div>
          ) : (
            <p className="mt-6 text-center text-xs text-ink-3">
              Collecting 7-day activity trend…
            </p>
          )}
        </div>
      </section>

      {loadError && (
        <div
          role="alert"
          className="mb-6 rounded-2xl border border-danger/30 bg-danger-soft p-4 text-xs font-medium text-danger"
        >
          {loadError}
        </div>
      )}

      {/* Deep Health Observability Strip (P58) */}
      {deepHealth && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-semibold uppercase ${
                deepHealth.status === "healthy"
                  ? "bg-accent-soft text-accent"
                  : deepHealth.status === "degraded"
                    ? "bg-gold-soft text-gold"
                    : "bg-danger-soft text-danger"
              }`}
            >
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              System {deepHealth.status}
            </span>
            <span className="text-ink-2 tabular-nums">
              Atlas:{" "}
              <strong className="text-ink">
                {deepHealth.mongo.latencyMs ?? "—"}ms
              </strong>
            </span>
            <span className="text-ink-2 tabular-nums">
              Worker lag:{" "}
              <strong className="text-ink">
                {deepHealth.worker.workerLagMinutes !== null
                  ? `${deepHealth.worker.workerLagMinutes}m`
                  : "—"}
              </strong>
            </span>
            <span className="text-ink-2">
              Cache:{" "}
              <strong className="text-ink">{deepHealth.cache.mode}</strong>
            </span>
            {deepHealth.catalog.queuedReplays > 0 && (
              <span className="rounded-full bg-gold-soft px-2 py-0.5 font-semibold text-gold tabular-nums">
                {deepHealth.catalog.queuedReplays} queued replays
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={webhookBusy}
              onClick={async () => {
                setWebhookBusy(true);
                setWebhookFeedback(null);
                try {
                  const res = await fetch("/api/admin/bot-webhook", { method: "POST" });
                  const data = (await res.json()) as {
                    ok?: boolean;
                    webhookUrl?: string;
                    error?: string;
                  };
                  setWebhookFeedback(
                    res.ok && data.ok
                      ? `Bot webhook active → ${data.webhookUrl}`
                      : data.error ?? "Failed to activate bot webhook."
                  );
                } catch {
                  setWebhookFeedback("Network error activating bot webhook.");
                } finally {
                  setWebhookBusy(false);
                }
              }}
              className="inline-flex min-h-9 items-center gap-1 rounded-full bg-accent px-3 text-[11px] font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-60"
            >
              <Zap className="h-3 w-3" aria-hidden="true" />
              {webhookBusy ? "Activating Bot…" : "Activate @HuluTeraBot Webhook"}
            </button>
            <a
              href="/api/health/deep"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-accent hover:underline"
            >
              Inspect JSON →
            </a>
          </div>
          {webhookFeedback && (
            <p role="status" className="w-full text-[11px] font-semibold text-accent">
              {webhookFeedback}
            </p>
          )}
        </div>
      )}

      {/* Dead-Letter & Cooldown Replay Queue (P57) */}
      {unhealthyCount > 0 && (
        <section className="mb-6 rounded-3xl border border-danger/30 bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="inline-flex items-center gap-2 font-display text-base font-semibold text-ink">
                <RefreshCw className="h-4 w-4 text-danger" aria-hidden="true" />
                Dead-Letter &amp; Cooldown Queue ({unhealthyCount} channels)
              </h2>
              <p className="mt-0.5 text-xs text-ink-2">
                Channels temporarily cooled down after transient Telegram errors. Replay
                them to reset health and prioritize in the next ingest run.
              </p>
            </div>
            <button
              type="button"
              disabled={mutatingShop === "__replay_all__"}
              onClick={() => void replayDeadLetters({ replayAll: true })}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-60"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Replay all failed ({unhealthyCount})
            </button>
          </div>
          {replayFeedback && (
            <p role="status" className="mt-3 text-xs font-semibold text-accent">
              {replayFeedback}
            </p>
          )}
          <ul className="mt-3 divide-y divide-line">
            {shops
              .filter((s) => s.consecutiveFailures > 0)
              .slice(0, 8)
              .map((s) => (
                <li
                  key={s.channel}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-ink" translate="no">
                      @{s.channel}
                    </span>{" "}
                    <span className="text-danger tabular-nums">
                      ({s.consecutiveFailures} fails)
                    </span>
                    {s.lastError && (
                      <p className="truncate text-[11px] text-ink-3">{s.lastError}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={mutatingShop === s.channel}
                    onClick={() => void replayDeadLetters({ channel: s.channel })}
                    className="inline-flex min-h-9 items-center rounded-lg border border-accent/30 bg-accent-soft px-3 text-[11px] font-semibold text-accent hover:bg-accent hover:text-accent-ink disabled:opacity-60"
                  >
                    Replay now
                  </button>
                </li>
              ))}
          </ul>
        </section>
      )}

      {/* Top KPI Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-2">Active shops</p>
          <p className="mt-1 font-display text-2xl font-bold text-ink tabular-nums">
            {activeCount} / {shops.length}
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-2">Pending claims</p>
          <p className="mt-1 font-display text-2xl font-bold text-gold tabular-nums">
            {overview?.pendingClaims.length ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-2">Channel issues</p>
          <p
            className={`mt-1 font-display text-2xl font-bold tabular-nums ${
              unhealthyCount > 0 ? "text-danger" : "text-accent"
            }`}
          >
            {unhealthyCount}
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-2">7d views</p>
          <p className="mt-1 font-display text-2xl font-bold text-ink tabular-nums">
            {(overview?.analytics7d.shopViews ?? 0) +
              (overview?.analytics7d.productViews ?? 0)}
          </p>
        </div>
        <div className="col-span-2 rounded-2xl border border-accent/30 bg-accent-soft/60 p-4 sm:col-span-1">
          <p className="text-xs font-semibold text-accent">7d Telegram clicks</p>
          <p className="mt-1 font-display text-2xl font-bold text-accent tabular-nums">
            {overview?.analytics7d.telegramClicks ?? 0}
          </p>
        </div>
      </div>

      {/* Add Channel + Pending Claims */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-3xl border border-line bg-surface p-5 lg:col-span-5">
          <h2 className="inline-flex items-center gap-2 font-display text-lg font-semibold text-ink">
            <Plus className="h-4 w-4 text-accent" aria-hidden="true" />
            Add public Telegram channel
          </h2>
          <p className="mt-1 text-xs text-ink-2">
            No code deploy needed. Added channels are picked up automatically by the
            next scheduled ingest run.
          </p>

          <form onSubmit={(e) => void handleAddChannel(e)} className="mt-4 space-y-3">
            <div>
              <label
                htmlFor="new-channel-handle"
                className="block text-xs font-semibold text-ink"
              >
                Channel handle or t.me link
              </label>
              <input
                id="new-channel-handle"
                type="text"
                value={newChannel}
                onChange={(e) => setNewChannel(e.target.value)}
                placeholder="@addisphones or https://t.me/addisphones"
                className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface"
              />
            </div>

            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-xs font-medium text-ink">
              <input
                type="checkbox"
                checked={newFeatured}
                onChange={(e) => setNewFeatured(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              Mark as Featured Storefront on homepage
            </label>

            <button
              type="submit"
              disabled={addBusy}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {addBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Add channel to sync queue
            </button>

            {addFeedback && (
              <p role="status" className="text-xs font-medium text-accent">
                {addFeedback}
              </p>
            )}
          </form>
        </section>

        <section className="rounded-3xl border border-line bg-surface p-5 lg:col-span-7">
          <h2 className="inline-flex items-center gap-2 font-display text-lg font-semibold text-ink">
            <ShieldCheck className="h-4 w-4 text-gold" aria-hidden="true" />
            Pending merchant claims ({overview?.pendingClaims.length ?? 0})
          </h2>

          {!overview || overview.pendingClaims.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-line-strong bg-surface-2/40 p-6 text-center text-xs text-ink-2">
              No pending claim requests right now.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {overview.pendingClaims.map((claim) => (
                <li
                  key={claim.channel}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/s/${encodeURIComponent(claim.channel)}`}
                      className="text-sm font-semibold text-ink hover:text-accent hover:underline"
                      translate="no"
                    >
                      @{claim.channel}
                    </Link>
                    <p className="text-xs text-ink-2">
                      Contact: <strong className="text-ink">{claim.claimContact}</strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={mutatingShop === claim.channel}
                      onClick={() =>
                        void patchShop(claim.channel, { approveClaim: true })
                      }
                      className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-accent px-3 text-xs font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-60"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={mutatingShop === claim.channel}
                      onClick={() =>
                        void patchShop(claim.channel, { rejectClaim: true })
                      }
                      className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-danger/30 bg-danger-soft px-3 text-xs font-semibold text-danger disabled:opacity-60"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      Reject
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Buyer Safety & Scam Moderation Queue */}
      {overview && (overview.flaggedListings?.length ?? 0) > 0 && (
        <section className="mt-6 rounded-3xl border border-danger/30 bg-surface p-5">
          <h2 className="inline-flex items-center gap-2 font-display text-lg font-semibold text-danger">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            Reported / Flagged Listings ({overview.flaggedListings?.length ?? 0})
          </h2>
          <p className="mt-1 text-xs text-ink-2">
            Listings flagged by buyers via the safety report form. Archive to remove from
            public search or dismiss false flags.
          </p>
          <ul className="mt-4 divide-y divide-line">
            {(overview.flaggedListings ?? []).map((flag) => {
              const key = `${flag.channel}:${flag.messageId}`;
              const busy = moderatingKey === key;
              return (
                <li
                  key={key}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/p/${encodeURIComponent(flag.channel)}/${flag.messageId}`}
                      className="text-sm font-semibold text-ink hover:text-accent hover:underline"
                    >
                      {flag.title}
                    </Link>
                    <p className="text-xs text-ink-2 tabular-nums">
                      @{flag.channel} · #{flag.messageId}
                      {flag.priceETB !== null
                        ? ` · ${flag.priceETB.toLocaleString("en-US")} ETB`
                        : ""}{" "}
                      · <strong className="text-danger">{flag.scamReports} report(s)</strong>
                      {flag.underReview ? " · Auto-flagged" : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setModeratingKey(key);
                        try {
                          await fetch("/api/admin/reports", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              channel: flag.channel,
                              messageId: flag.messageId,
                              action: "archive",
                            }),
                          });
                          await fetchOverview();
                        } finally {
                          setModeratingKey(null);
                        }
                      }}
                      className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-danger px-3 text-xs font-semibold text-surface hover:opacity-90 disabled:opacity-60"
                    >
                      Archive &amp; Hide
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setModeratingKey(key);
                        try {
                          await fetch("/api/admin/reports", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              channel: flag.channel,
                              messageId: flag.messageId,
                              action: "dismiss",
                            }),
                          });
                          await fetchOverview();
                        } finally {
                          setModeratingKey(null);
                        }
                      }}
                      className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-line bg-surface-2 px-3 text-xs font-semibold text-ink hover:border-line-strong disabled:opacity-60"
                    >
                      Dismiss
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Channels Health & Controls Table */}
      <section className="mt-6 rounded-3xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="inline-flex items-center gap-2 font-display text-lg font-semibold text-ink">
            <Store className="h-4 w-4 text-accent" aria-hidden="true" />
            Channels &amp; sync health ({filteredShops.length})
          </h2>
          <input
            type="search"
            value={shopFilter}
            onChange={(e) => setShopFilter(e.target.value)}
            placeholder="Filter @channel…"
            aria-label="Filter channels"
            className="min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-xs text-ink placeholder:text-ink-3 focus:border-accent sm:w-64"
          />
        </div>

        {magicLinkInfo && (
          <div
            role="status"
            className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-accent/30 bg-accent-soft/60 px-4 py-3 text-xs"
          >
            <div className="min-w-0">
              <p className="font-semibold text-accent">
                15-min Merchant OS login link for @{magicLinkInfo.channel}
                {magicLinkInfo.copied ? " (copied to clipboard!)" : ""}
              </p>
              <p className="mt-0.5 truncate font-mono text-[11px] text-ink-2">
                {magicLinkInfo.url}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <a
                href={magicLinkInfo.url}
                className="inline-flex min-h-9 items-center rounded-lg bg-accent px-3 text-[11px] font-semibold text-accent-ink hover:bg-accent-hover"
              >
                Open Portal
              </a>
              <button
                type="button"
                onClick={() => setMagicLinkInfo(null)}
                aria-label="Dismiss login link"
                className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-line bg-surface text-ink-2 hover:text-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line text-ink-3">
                <th className="py-2.5 pr-3 font-semibold">Channel</th>
                <th className="px-3 py-2.5 font-semibold">Items</th>
                <th className="px-3 py-2.5 font-semibold">Health</th>
                <th className="px-3 py-2.5 font-semibold">Status</th>
                <th className="py-2.5 pl-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredShops.map((shop) => (
                <tr key={shop.channel} className="align-middle">
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/s/${encodeURIComponent(shop.channel)}`}
                        className="font-semibold text-ink hover:text-accent hover:underline"
                        translate="no"
                      >
                        @{shop.channel}
                      </Link>
                      {shop.botConnected && (
                        <span
                          title="Real-time Bot Connected"
                          className="inline-flex items-center gap-0.5 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent"
                        >
                          <Zap className="h-2.5 w-2.5" aria-hidden="true" />
                          Bot
                        </span>
                      )}
                      {shop.claimed && (
                        <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[10px] font-semibold text-gold">
                          Verified
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3 tabular-nums text-ink-2">
                    <strong className="text-ink">{shop.availableProducts}</strong> /{" "}
                    {shop.totalProducts}
                  </td>
                  <td className="px-3 py-3">
                    {shop.consecutiveFailures > 0 ? (
                      <span className="rounded-full bg-danger-soft px-2 py-0.5 font-semibold text-danger">
                        {shop.healthStatus} ({shop.consecutiveFailures} fails)
                      </span>
                    ) : (
                      <span className="rounded-full bg-accent-soft px-2 py-0.5 font-semibold text-accent">
                        healthy
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`font-semibold ${
                        shop.isActive ? "text-accent" : "text-ink-3"
                      }`}
                    >
                      {shop.isActive ? "Active" : "Paused"}
                    </span>
                  </td>
                  <td className="py-3 pl-3">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={mutatingShop === shop.channel}
                        onClick={() => void generateMagicLink(shop.channel)}
                        title="Generate 15-minute Merchant OS login link"
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-accent/30 bg-accent-soft/60 px-2.5 text-[11px] font-semibold text-accent hover:bg-accent-soft disabled:opacity-60"
                      >
                        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                        Login link
                      </button>
                      <Link
                        href={`/s/${encodeURIComponent(shop.channel)}/insights`}
                        title="Merchant Insights Pitch Card"
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-line bg-surface-2 px-2.5 text-[11px] font-semibold text-ink hover:border-line-strong"
                      >
                        <BarChart3 className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                        Insights
                      </Link>
                      <button
                        type="button"
                        disabled={mutatingShop === shop.channel}
                        onClick={() =>
                          void patchShop(shop.channel, { featured: !shop.featured })
                        }
                        className={`inline-flex min-h-9 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
                          shop.featured
                            ? "border-gold/40 bg-gold-soft text-gold"
                            : "border-line bg-surface-2 text-ink-2 hover:text-ink"
                        }`}
                      >
                        <Star className="h-3.5 w-3.5" aria-hidden="true" />
                        Featured
                      </button>
                      <button
                        type="button"
                        disabled={mutatingShop === shop.channel}
                        onClick={() =>
                          void patchShop(shop.channel, { isActive: !shop.isActive })
                        }
                        className="inline-flex min-h-9 items-center rounded-lg border border-line bg-surface-2 px-2.5 text-[11px] font-semibold text-ink hover:border-line-strong"
                      >
                        {shop.isActive ? "Pause" : "Enable"}
                      </button>
                      {shop.consecutiveFailures > 0 && (
                        <button
                          type="button"
                          disabled={mutatingShop === shop.channel}
                          onClick={() =>
                            void patchShop(shop.channel, { resetHealth: true })
                          }
                          className="inline-flex min-h-9 items-center rounded-lg border border-accent/30 bg-accent-soft px-2.5 text-[11px] font-semibold text-accent"
                        >
                          Reset health
                        </button>
                      )}
                      <a
                        href={`https://t.me/${shop.channel}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open @${shop.channel} on Telegram`}
                        className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-line bg-surface-2 text-ink-2 hover:text-ink"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Pending Boost Requests (P52) */}
      {overview?.pendingBoosts && overview.pendingBoosts.length > 0 && (
        <section className="mt-6 rounded-3xl border border-gold/40 bg-surface p-5">
          <h2 className="inline-flex items-center gap-2 font-display text-lg font-semibold text-ink">
            <Star className="h-4 w-4 text-gold" aria-hidden="true" />
            Pending Featured Boost Requests ({overview.pendingBoosts.length})
          </h2>
          <p className="mt-1 text-xs text-ink-2">
            Verify the Telebirr / Chapa / CBE receipt reference below and click Approve to
            activate the Featured Storefront placement automatically.
          </p>
          <ul className="mt-4 divide-y divide-line">
            {overview.pendingBoosts.map((boost) => (
              <li
                key={boost.boostId}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-ink">
                    <span translate="no">@{boost.channel}</span> · {boost.planLabel} (
                    <span className="tabular-nums">
                      {boost.amountETB.toLocaleString("en-US")} ETB
                    </span>
                    )
                  </p>
                  <p className="text-ink-2">
                    Method: <strong className="uppercase text-ink">{boost.paymentMethod}</strong> ·
                    Ref: <strong className="font-mono text-ink">{boost.receiptRef}</strong>
                    {boost.note ? ` · "${boost.note}"` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={mutatingShop === boost.boostId}
                    onClick={async () => {
                      setMutatingShop(boost.boostId);
                      try {
                        await fetch(
                          `/api/admin/boosts/${encodeURIComponent(boost.boostId)}`,
                          {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ action: "approve" }),
                          }
                        );
                        await fetchOverview();
                      } finally {
                        setMutatingShop(null);
                      }
                    }}
                    className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-accent px-3.5 text-xs font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-60"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Approve &amp; Feature
                  </button>
                  <button
                    type="button"
                    disabled={mutatingShop === boost.boostId}
                    onClick={async () => {
                      setMutatingShop(boost.boostId);
                      try {
                        await fetch(
                          `/api/admin/boosts/${encodeURIComponent(boost.boostId)}`,
                          {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ action: "reject" }),
                          }
                        );
                        await fetchOverview();
                      } finally {
                        setMutatingShop(null);
                      }
                    }}
                    className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-danger/30 bg-danger-soft px-3 text-xs font-semibold text-danger disabled:opacity-60"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    Reject
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Discovered Channels Queue (from bun run discover) */}
      {overview?.discoveredChannels && overview.discoveredChannels.length > 0 && (
        <section className="mt-6 rounded-3xl border border-line bg-surface p-5">
          <h2 className="inline-flex items-center gap-2 font-display text-lg font-semibold text-ink">
            <Plus className="h-4 w-4 text-accent" aria-hidden="true" />
            Auto-discovered Ethiopian channels ({overview.discoveredChannels.length})
          </h2>
          <p className="mt-1 text-xs text-ink-2">
            Public commerce channels discovered automatically from cross-links. Approve any
            channel in 1 click to add it to the sync queue.
          </p>
          <ul className="mt-4 divide-y divide-line">
            {overview.discoveredChannels.map((cand) => (
              <li
                key={cand.channel}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-ink" translate="no">
                    @{cand.channel}{" "}
                    <span className="font-normal text-ink-2">· {cand.name}</span>
                  </p>
                  <p className="text-ink-2 tabular-nums">
                    Commerce score {cand.commerceScore}% ({cand.commercePosts}/
                    {cand.totalPosts} posts)
                    {cand.subscribersRaw ? ` · ${cand.subscribersRaw} subs` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={mutatingShop === cand.channel}
                  onClick={async () => {
                    setMutatingShop(cand.channel);
                    try {
                      await fetch("/api/admin/shops", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ channel: cand.channel }),
                      });
                      await fetchOverview();
                    } finally {
                      setMutatingShop(null);
                    }
                  }}
                  className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-accent px-3.5 text-xs font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-60"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add to sync
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Recent Sync Jobs Log */}
      <section className="mt-6 rounded-3xl border border-line bg-surface p-5">
        <h2 className="inline-flex items-center gap-2 font-display text-lg font-semibold text-ink">
          <Activity className="h-4 w-4 text-accent" aria-hidden="true" />
          Recent ingest sync jobs
        </h2>
        {!overview || overview.recentSyncJobs.length === 0 ? (
          <p className="mt-4 text-xs text-ink-2">No sync job logs recorded yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-line text-ink-3">
                  <th className="py-2 pr-3 font-semibold">Mode</th>
                  <th className="px-3 py-2 font-semibold">Channels</th>
                  <th className="px-3 py-2 font-semibold">Fast / Gemini / Cached</th>
                  <th className="px-3 py-2 font-semibold">Sold / WebP</th>
                  <th className="px-3 py-2 font-semibold">Duration</th>
                  <th className="py-2 pl-3 text-right font-semibold">Errors</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {overview.recentSyncJobs.map((job) => (
                  <tr key={job.id}>
                    <td className="py-2.5 pr-3 font-semibold text-ink">{job.mode}</td>
                    <td className="px-3 py-2.5 text-ink-2">
                      {job.channelsTargeted}
                      {job.channelsSkippedCooldown > 0
                        ? ` (${job.channelsSkippedCooldown} cooled)`
                        : ""}
                    </td>
                    <td className="px-3 py-2.5 text-ink-2">
                      {job.fastPathParsed} / {job.geminiParsed} / {job.cachedReused}
                    </td>
                    <td className="px-3 py-2.5 text-ink-2">
                      {job.soldFlipped} sold · {job.webpUploadedCount} imgs
                    </td>
                    <td className="px-3 py-2.5 text-ink-2">
                      {Math.round(job.durationMs / 1000)}s
                    </td>
                    <td
                      className={`py-2.5 pl-3 text-right font-semibold ${
                        job.errorCount > 0 ? "text-danger" : "text-accent"
                      }`}
                    >
                      {job.errorCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
