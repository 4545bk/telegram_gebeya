"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  BellRing,
  CheckCircle2,
  Loader2,
  MapPin,
  Radio,
  RefreshCw,
  Send,
  Sparkles,
  Users,
} from "lucide-react";
import { ETHIOPIAN_CITIES } from "@/lib/cities";

interface PushStatsResponse {
  ok: boolean;
  pushConfigured: boolean;
  botConfigured: boolean;
  defaultDealsChannel: string | null;
  stats: {
    total: number;
    active: number;
    byCity: Array<{ city: string; count: number }>;
  };
  recentBroadcasts: Array<{
    id: string;
    mode: string;
    title: string;
    sent: number;
    failed: number;
    target: string | null;
    createdAt: string | null;
  }>;
}

const PUSH_TEMPLATES = [
  {
    label: "Daily Price Drops",
    title: "🔥 Today's Biggest Price Drops on HuluTera",
    body: "Verified Ethiopian Telegram shops just cut prices on phones, laptops & more. Compare before they sell out!",
    url: "/trending",
  },
  {
    label: "Phones & Laptops",
    title: "📱 Fresh iPhones & Laptops Just Landed",
    body: "Compare verified Addis & regional tech shops side-by-side with live ETB prices on HuluTera.",
    url: "/c/phones",
  },
  {
    label: "Verified Cars",
    title: "🚗 New Verified Car Deals in Ethiopia",
    body: "Check today's freshly synced BYD, Toyota & Hyundai listings directly from trusted Telegram auto channels.",
    url: "/c/cars",
  },
] as const;

export function AdminPushClient() {
  const [data, setData] = useState<PushStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Web Push composer state
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("/trending");
  const [city, setCity] = useState("all");
  const [sendingPush, setSendingPush] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  // Telegram Daily Deals broadcaster state
  const [channelId, setChannelId] = useState("");
  const [maxItems, setMaxItems] = useState(3);
  const [sendingTg, setSendingTg] = useState(false);
  const [tgFeedback, setTgFeedback] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/push", { cache: "no-store" });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        setError(errJson.error || `Failed to load broadcast stats (${res.status}).`);
        return;
      }
      const json = (await res.json()) as PushStatsResponse;
      setData(json);
      setChannelId((prev) => prev || json.defaultDealsChannel || "");
    } catch {
      setError("Network error while loading broadcast data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const handleSendPush = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendingPush) return;
    setSendingPush(true);
    setPushFeedback(null);
    try {
      const res = await fetch("/api/admin/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "push",
          title,
          body,
          url: url.trim() || "/trending",
          city: city === "all" ? null : city,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        sent?: number;
        failed?: number;
        deactivated?: number;
        total?: number;
      };
      if (!res.ok || !json.ok) {
        setPushFeedback({
          kind: "error",
          text: json.error || "Web Push broadcast failed.",
        });
      } else {
        setPushFeedback({
          kind: "success",
          text:
            (json.total ?? 0) === 0
              ? "No active browser subscribers match that filter yet."
              : `Delivered to ${json.sent ?? 0}/${json.total ?? 0} subscribers${
                  json.deactivated ? ` (${json.deactivated} expired cleaned up)` : ""
                }.`,
        });
        void loadStats();
      }
    } catch {
      setPushFeedback({
        kind: "error",
        text: "Network error sending Web Push broadcast.",
      });
    } finally {
      setSendingPush(false);
    }
  };

  const handleBroadcastTelegram = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendingTg) return;
    setSendingTg(true);
    setTgFeedback(null);
    try {
      const res = await fetch("/api/admin/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "telegram_deals",
          channelId: channelId.trim() || undefined,
          maxItems,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        postedCount?: number;
        targetChannel?: string | null;
      };
      if (!res.ok || !json.ok) {
        setTgFeedback({
          kind: "error",
          text: json.error || "Telegram channel broadcast failed.",
        });
      } else {
        setTgFeedback({
          kind: "success",
          text: `Posted ${json.postedCount ?? 0} top deals to ${json.targetChannel ?? "Telegram channel"}.`,
        });
        void loadStats();
      }
    } catch {
      setTgFeedback({
        kind: "error",
        text: "Network error posting to Telegram channel.",
      });
    } finally {
      setSendingTg(false);
    }
  };

  return (
    <main id="main-content" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/admin"
            className="mb-2 inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-ink-2 transition-colors hover:text-accent"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Ops Admin
          </Link>
          <p className="text-xs font-semibold text-accent">Retention &amp; Growth</p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Push &amp; Daily Deals Broadcast Studio
          </h1>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void loadStats()}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Refresh
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-6 rounded-2xl border border-danger/30 bg-danger-soft p-4 text-xs font-medium text-danger"
        >
          {error}
        </div>
      )}

      {/* KPI Strip */}
      <section
        aria-label="Broadcast readiness and subscriber counts"
        className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4"
      >
        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-2">
            <Users className="h-4 w-4 text-accent" aria-hidden="true" />
            Active Push Devices
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-ink">
            {data ? data.stats.active.toLocaleString("en-US") : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-3 tabular-nums">
            {data ? `${data.stats.total} total registered` : "Loading…"}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-2">
            <BellRing className="h-4 w-4 text-accent" aria-hidden="true" />
            Web Push VAPID
          </div>
          <p className="mt-2 text-sm font-bold text-ink">
            {data ? (
              data.pushConfigured ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-semibold text-success">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Configured
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-semibold text-warning">
                  Keys Needed
                </span>
              )
            ) : (
              "—"
            )}
          </p>
          <p className="mt-1 text-[11px] text-ink-3">Chrome, Edge &amp; Android PWA</p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-2">
            <Radio className="h-4 w-4 text-accent" aria-hidden="true" />
            @HuluTeraBot
          </div>
          <p className="mt-2 text-sm font-bold text-ink">
            {data ? (
              data.botConfigured ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-semibold text-success">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Connected
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-semibold text-warning">
                  Token Missing
                </span>
              )
            ) : (
              "—"
            )}
          </p>
          <p className="mt-1 text-[11px] text-ink-3">Daily deals channel poster</p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-2">
            <MapPin className="h-4 w-4 text-accent" aria-hidden="true" />
            Top Subscriber City
          </div>
          <p className="mt-2 truncate font-display text-lg font-bold text-ink">
            {data?.stats.byCity[0]?.city ?? "All Ethiopia"}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-3 tabular-nums">
            {data?.stats.byCity[0]
              ? `${data.stats.byCity[0].count} active devices`
              : "No subscribers yet"}
          </p>
        </div>
      </section>

      {/* City breakdown pills */}
      {data && data.stats.byCity.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface px-4 py-3">
          <span className="text-xs font-semibold text-ink-2">Subscribers by city:</span>
          {data.stats.byCity.map((entry) => (
            <span
              key={entry.city}
              className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1 text-xs font-medium text-ink"
            >
              <span>{entry.city}</span>
              <span className="rounded-full bg-accent-soft px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-accent">
                {entry.count}
              </span>
            </span>
          ))}
        </div>
      )}

      {/* Two-Column Broadcast Studio */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Card 1: Native Browser Web Push Composer */}
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-ink">
                Web Push Alert Composer
              </h2>
              <p className="mt-0.5 text-xs text-ink-2">
                Instant native phone &amp; desktop notifications for opted-in buyers.
              </p>
            </div>
            <BellRing className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
          </div>

          {/* One-tap templates */}
          <div className="mb-4 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink-3">
              <Sparkles className="h-3 w-3 text-accent" aria-hidden="true" />
              Quick fill:
            </span>
            {PUSH_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => {
                  setTitle(tpl.title);
                  setBody(tpl.body);
                  setUrl(tpl.url);
                }}
                className="min-h-8 rounded-full border border-line bg-surface-2 px-2.5 text-[11px] font-semibold text-ink-2 transition-colors hover:border-accent/40 hover:text-accent"
              >
                {tpl.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSendPush} className="space-y-4">
            <div>
              <label htmlFor="push-title" className="mb-1.5 block text-xs font-semibold text-ink">
                Notification Title
              </label>
              <input
                id="push-title"
                type="text"
                required
                maxLength={80}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="🔥 iPhone 15 Pro dropped 12% in Addis"
                className="min-h-11 w-full rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="push-body" className="mb-1.5 block text-xs font-semibold text-ink">
                Message Body
              </label>
              <textarea
                id="push-body"
                required
                rows={3}
                maxLength={200}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Tap to compare prices across verified Ethiopian Telegram shops on HuluTera."
                className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="push-url" className="mb-1.5 block text-xs font-semibold text-ink">
                  Landing Path
                </label>
                <input
                  id="push-url"
                  type="text"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="/trending"
                  className="min-h-11 w-full rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="push-city" className="mb-1.5 block text-xs font-semibold text-ink">
                  Target City
                </label>
                <select
                  id="push-city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-line bg-canvas px-3 text-sm text-ink focus:border-accent focus:outline-none"
                >
                  <option value="all">All Ethiopia</option>
                  {ETHIOPIAN_CITIES.map((c) => (
                    <option key={c.slug} value={c.name}>
                      {c.name} ({c.am})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Live device preview */}
            <div className="rounded-xl border border-line bg-surface-2 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-3">
                Notification Preview
              </p>
              <div className="mt-2 flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand font-display text-xs font-bold text-accent-ink">
                  HT
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-ink">
                    {title.trim() || "HuluTera Deal Alert"}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-ink-2">
                    {body.trim() || "Your alert preview appears here as buyers see it."}
                  </p>
                  <p className="mt-1 text-[11px] text-ink-3">
                    hulutera.com{url.trim().startsWith("/") ? url.trim() : "/trending"}
                  </p>
                </div>
              </div>
            </div>

            {pushFeedback && (
              <div
                role="status"
                aria-live="polite"
                className={`rounded-xl border p-3 text-xs font-medium ${
                  pushFeedback.kind === "success"
                    ? "border-success/30 bg-success-soft text-success"
                    : "border-danger/30 bg-danger-soft text-danger"
                }`}
              >
                {pushFeedback.text}
              </div>
            )}

            <button
              type="submit"
              disabled={sendingPush || !data?.pushConfigured}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {sendingPush ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              {sendingPush ? "Sending Push Broadcast…" : "Send Web Push Alert"}
            </button>
          </form>
        </section>

        {/* Card 2: Daily Deals Telegram Channel Broadcaster */}
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-ink">
                Daily Deals Telegram Broadcaster
              </h2>
              <p className="mt-0.5 text-xs text-ink-2">
                Auto-picks today&apos;s highest-value visual deals from distinct shops and posts
                them to your public Telegram channel with direct HuluTera links.
              </p>
            </div>
            <Radio className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
          </div>

          <div className="mb-4 rounded-xl border border-line bg-surface-2 p-3.5 text-xs text-ink-2">
            <p className="font-semibold text-ink">Setup checklist (once):</p>
            <ol className="mt-1.5 list-decimal space-y-1 pl-4">
              <li>Create a public Telegram channel (e.g. <code className="font-mono text-ink">@HuluTeraDeals</code>).</li>
              <li>Add <code className="font-mono text-ink">@HuluTeraBot</code> as a channel Administrator with &ldquo;Post messages&rdquo; permission.</li>
              <li>Enter the channel username below (or set <code className="font-mono text-ink">TELEGRAM_DEALS_CHANNEL_ID</code> in Vercel).</li>
            </ol>
          </div>

          <form onSubmit={handleBroadcastTelegram} className="space-y-4">
            <div>
              <label
                htmlFor="tg-channel"
                className="mb-1.5 block text-xs font-semibold text-ink"
              >
                Target Telegram Channel
              </label>
              <input
                id="tg-channel"
                type="text"
                value={channelId}
                onChange={(e) => setChannelId(e.target.value)}
                placeholder="@HuluTeraDeals or -1001234567890"
                className="min-h-11 w-full rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="tg-max-items"
                className="mb-1.5 block text-xs font-semibold text-ink"
              >
                Deals to Post (distinct shops)
              </label>
              <select
                id="tg-max-items"
                value={maxItems}
                onChange={(e) => setMaxItems(Number(e.target.value))}
                className="min-h-11 w-full rounded-xl border border-line bg-canvas px-3 text-sm text-ink focus:border-accent focus:outline-none"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    Top {n} {n === 1 ? "deal" : "deals"}
                  </option>
                ))}
              </select>
            </div>

            {tgFeedback && (
              <div
                role="status"
                aria-live="polite"
                className={`rounded-xl border p-3 text-xs font-medium ${
                  tgFeedback.kind === "success"
                    ? "border-success/30 bg-success-soft text-success"
                    : "border-danger/30 bg-danger-soft text-danger"
                }`}
              >
                {tgFeedback.text}
              </div>
            )}

            <button
              type="submit"
              disabled={sendingTg || !data?.botConfigured}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-accent bg-accent-soft px-4 text-sm font-semibold text-accent transition-colors hover:bg-accent hover:text-accent-ink disabled:cursor-not-allowed disabled:opacity-50"
            >
              {sendingTg ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Radio className="h-4 w-4" aria-hidden="true" />
              )}
              {sendingTg ? "Posting Deals to Telegram…" : "Broadcast Today's Top Deals"}
            </button>
          </form>
        </section>
      </div>

      {/* Recent Broadcast History */}
      <section className="mt-6 rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <h2 className="font-display text-base font-semibold text-ink">
          Recent Broadcast History
        </h2>
        {!data || data.recentBroadcasts.length === 0 ? (
          <p className="mt-3 text-xs text-ink-3">
            No broadcasts sent yet. Your Web Push and Daily Deals Telegram posts will appear here.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-line">
            {data.recentBroadcasts.map((row) => (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        row.mode === "telegram_deals"
                          ? "bg-accent-soft text-accent"
                          : "bg-surface-2 text-ink"
                      }`}
                    >
                      {row.mode === "telegram_deals" ? "Telegram Deals" : "Web Push"}
                    </span>
                    <span className="truncate font-semibold text-ink">{row.title}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-ink-3">
                    Target: {row.target || "All Ethiopia"}
                    {row.createdAt
                      ? ` · ${new Date(row.createdAt).toLocaleString("en-US", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}`
                      : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2 tabular-nums">
                  <span className="rounded-full bg-success-soft px-2.5 py-0.5 text-[11px] font-semibold text-success">
                    {row.sent} sent
                  </span>
                  {row.failed > 0 && (
                    <span className="rounded-full bg-danger-soft px-2.5 py-0.5 text-[11px] font-semibold text-danger">
                      {row.failed} failed
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
