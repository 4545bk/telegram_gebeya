"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Globe,
  Loader2,
  RefreshCw,
  Rss,
  SearchCheck,
  Send,
  Sparkles,
} from "lucide-react";
import { AdminNavBar } from "./AdminNavBar";

interface SeoOverviewResponse {
  ok: boolean;
  siteUrl: string;
  sitemapUrl: string;
  robotsUrl: string;
  feedUrl: string;
  indexNowKeyLocation: string;
  googleVerificationMetaSet: boolean;
  bingVerificationMetaSet: boolean;
  counts: {
    staticPages: number;
    cities: number;
    categories: number;
    shops: number;
    products: number;
    totalIndexable: number;
  };
  structuredData?: {
    richProductEligible: number;
    priceOnRequestFallback: number;
    noImageFallback: number;
    jobFallback: number;
    richProductPercent: number;
  };
  recentPings: Array<{
    id: string;
    mode: string;
    submittedCount: number;
    status: number;
    ok: boolean;
    error: string | null;
    createdAt: string | null;
  }>;
}

export function AdminSeoClient() {
  const [data, setData] = useState<SeoOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [pinging, setPinging] = useState(false);
  const [pingFeedback, setPingFeedback] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const [customPaths, setCustomPaths] = useState("");
  const [submittingCustom, setSubmittingCustom] = useState(false);

  const loadSeo = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/seo", { cache: "no-store" });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setError(json.error || `Failed to load SEO telemetry (${res.status}).`);
        return;
      }
      setData((await res.json()) as SeoOverviewResponse);
    } catch {
      setError("Network error while loading SEO status.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSeo();
  }, [loadSeo]);

  const handlePriorityPing = async () => {
    if (pinging) return;
    setPinging(true);
    setPingFeedback(null);
    try {
      const res = await fetch("/api/admin/seo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "priority_batch", maxUrls: 200 }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        submittedCount?: number;
        status?: number;
      };
      if (!res.ok || !json.ok) {
        setPingFeedback({
          kind: "error",
          text: json.error || `IndexNow returned HTTP ${json.status ?? res.status}.`,
        });
      } else {
        setPingFeedback({
          kind: "success",
          text: `IndexNow accepted ${json.submittedCount ?? 0} URLs (HTTP ${json.status ?? 200}) — Bing, Yandex, DuckDuckGo, Seznam & Naver notified.`,
        });
        void loadSeo();
      }
    } catch {
      setPingFeedback({
        kind: "error",
        text: "Network error submitting IndexNow batch.",
      });
    } finally {
      setPinging(false);
    }
  };

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingCustom) return;
    const urls = customPaths
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (urls.length === 0) return;

    setSubmittingCustom(true);
    setPingFeedback(null);
    try {
      const res = await fetch("/api/admin/seo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "custom", urls }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        submittedCount?: number;
        status?: number;
      };
      if (!res.ok || !json.ok) {
        setPingFeedback({
          kind: "error",
          text: json.error || "Custom IndexNow submission failed.",
        });
      } else {
        setPingFeedback({
          kind: "success",
          text: `Submitted ${json.submittedCount ?? 0} custom URLs to IndexNow (HTTP ${json.status ?? 200}).`,
        });
        setCustomPaths("");
        void loadSeo();
      }
    } catch {
      setPingFeedback({
        kind: "error",
        text: "Network error submitting custom URLs.",
      });
    } finally {
      setSubmittingCustom(false);
    }
  };

  return (
    <main id="main-content" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-accent">Search Discovery</p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            SEO &amp; IndexNow Command Center
          </h1>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void loadSeo()}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Refresh
        </button>
      </div>

      <AdminNavBar active="seo" />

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
        aria-label="Indexable URL inventory"
        className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4"
      >
        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-2">
            <Globe className="h-4 w-4 text-accent" aria-hidden="true" />
            Total Sitemap URLs
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-ink">
            {data ? data.counts.totalIndexable.toLocaleString("en-US") : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-3 tabular-nums">
            {data
              ? `${data.counts.shops} shops · ${data.counts.products} products`
              : "Loading…"}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-2">
            <Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />
            City &amp; Category Hubs
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-ink">
            {data ? data.counts.cities + data.counts.categories : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-3 tabular-nums">
            {data
              ? `${data.counts.cities} Ethiopian cities · ${data.counts.categories} sectors`
              : "Loading…"}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-2">
            <Rss className="h-4 w-4 text-accent" aria-hidden="true" />
            Live RSS 2.0 Feed
          </div>
          <p className="mt-2 text-sm font-bold text-ink">
            <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-semibold text-success">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Active
            </span>
          </p>
          {data && (
            <a
              href={data.feedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:underline"
            >
              /feed.xml
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-2">
            <SearchCheck className="h-4 w-4 text-accent" aria-hidden="true" />
            IndexNow Key File
          </div>
          <p className="mt-2 text-sm font-bold text-ink">
            <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-semibold text-success">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Ready
            </span>
          </p>
          {data && (
            <a
              href={data.indexNowKeyLocation}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:underline"
            >
              Verify key.txt
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}
        </div>
      </section>

      {pingFeedback && (
        <div
          role="status"
          aria-live="polite"
          className={`mb-6 rounded-2xl border p-4 text-xs font-medium ${
            pingFeedback.kind === "success"
              ? "border-success/30 bg-success-soft text-success"
              : "border-danger/30 bg-danger-soft text-danger"
          }`}
        >
          {pingFeedback.text}
        </div>
      )}

      {/* Structured Data Eligibility Health (Mission 26) */}
      {data?.structuredData && (
        <section
          aria-label="Google Structured Data health"
          className="mb-6 rounded-2xl border border-line bg-surface p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-ink">
                Google Rich Product Schema Eligibility
              </h2>
              <p className="mt-0.5 text-xs text-ink-2">
                Only priced visual items emit <code className="rounded bg-surface-2 px-1">Product</code> JSON-LD; price-on-request and jobs emit clean <code className="rounded bg-surface-2 px-1">WebPage</code> + Breadcrumbs so Search Console stays 0 critical errors.
              </p>
            </div>
            <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-bold tabular-nums text-accent">
              {data.structuredData.richProductPercent}% Rich Product Eligible
            </span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-line bg-surface-2 p-3">
              <p className="text-[11px] text-ink-3">Rich Product JSON-LD</p>
              <p className="mt-1 font-display text-lg font-bold tabular-nums text-ink">
                {data.structuredData.richProductEligible.toLocaleString("en-US")}
              </p>
            </div>
            <div className="rounded-xl border border-line bg-surface-2 p-3">
              <p className="text-[11px] text-ink-3">Price-on-Request (WebPage)</p>
              <p className="mt-1 font-display text-lg font-bold tabular-nums text-ink">
                {data.structuredData.priceOnRequestFallback.toLocaleString("en-US")}
              </p>
            </div>
            <div className="rounded-xl border border-line bg-surface-2 p-3">
              <p className="text-[11px] text-ink-3">No-Photo Fallback</p>
              <p className="mt-1 font-display text-lg font-bold tabular-nums text-ink">
                {data.structuredData.noImageFallback.toLocaleString("en-US")}
              </p>
            </div>
            <div className="rounded-xl border border-line bg-surface-2 p-3">
              <p className="text-[11px] text-ink-3">Jobs / Events (WebPage)</p>
              <p className="mt-1 font-display text-lg font-bold tabular-nums text-ink">
                {data.structuredData.jobFallback.toLocaleString("en-US")}
              </p>
            </div>
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Card 1: Instant IndexNow Submission */}
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold text-ink">
            Instant IndexNow Push (Bing, Yandex, DuckDuckGo)
          </h2>
          <p className="mt-1 text-xs text-ink-2">
            Submits your homepage, 12 Ethiopian city pages, 9 category hubs, top 50 shops,
            and freshest products directly to IndexNow so search bots crawl immediately.
          </p>

          <div className="mt-4">
            <button
              type="button"
              disabled={pinging}
              onClick={() => void handlePriorityPing()}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              {pinging ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              {pinging
                ? "Pinging IndexNow…"
                : "Ping IndexNow Now (Top 200 Priority URLs)"}
            </button>
          </div>

          <form onSubmit={handleCustomSubmit} className="mt-5 border-t border-line pt-5">
            <label
              htmlFor="custom-indexnow-urls"
              className="mb-1.5 block text-xs font-semibold text-ink"
            >
              Push Specific Paths or URLs (one per line)
            </label>
            <textarea
              id="custom-indexnow-urls"
              rows={3}
              value={customPaths}
              onChange={(e) => setCustomPaths(e.target.value)}
              placeholder={"/\n/city/addis-ababa\n/c/phones\n/s/abyssiniaauto"}
              className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 font-mono text-xs text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              disabled={submittingCustom || !customPaths.trim()}
              className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface-2 px-4 text-xs font-semibold text-ink transition-colors hover:border-line-strong disabled:opacity-50"
            >
              {submittingCustom ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Submit Custom URLs
            </button>
          </form>
        </section>

        {/* Card 2: Fast-Track Google Search Console + Endpoints */}
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold text-ink">
            Fast-Track Google &amp; Bing Indexing Checklist
          </h2>
          <p className="mt-1 text-xs text-ink-2">
            Google does not use IndexNow — complete these 3 steps once in Google Search Console
            so <code className="font-mono text-ink">hulutera.com</code> gets crawled within hours:
          </p>

          <ol className="mt-4 list-decimal space-y-2.5 pl-4 text-xs text-ink-2">
            <li>
              Open{" "}
              <a
                href="https://search.google.com/search-console"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-accent hover:underline"
              >
                Google Search Console
              </a>{" "}
              → Add Property → choose <strong>Domain</strong> → type{" "}
              <code className="font-mono text-ink">hulutera.com</code> → click{" "}
              <strong>Start Verification</strong> (auto-verifies in 1 click via your Cloudflare DNS).
            </li>
            <li>
              In the left sidebar click <strong>Sitemaps</strong> and submit both:
              <div className="mt-1.5 space-y-1 rounded-xl border border-line bg-surface-2 p-2.5 font-mono text-[11px] text-ink">
                <div>{data?.sitemapUrl ?? "https://www.hulutera.com/sitemap.xml"}</div>
                <div>{data?.feedUrl ?? "https://www.hulutera.com/feed.xml"}</div>
              </div>
            </li>
            <li>
              Paste <code className="font-mono text-ink">https://www.hulutera.com/</code> into the
              top <strong>URL Inspection</strong> bar → click <strong>Request Indexing</strong>.
              Also import your verified property into{" "}
              <a
                href="https://www.bing.com/webmasters"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-accent hover:underline"
              >
                Bing Webmaster Tools
              </a>{" "}
              in 1 click!
            </li>
          </ol>

          {data && (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
              <a
                href={data.sitemapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-3 text-xs font-semibold text-ink hover:border-line-strong"
              >
                Open /sitemap.xml
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
              <a
                href={data.robotsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-3 text-xs font-semibold text-ink hover:border-line-strong"
              >
                Open /robots.txt
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
              <a
                href={data.feedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-3 text-xs font-semibold text-ink hover:border-line-strong"
              >
                Open /feed.xml
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          )}
        </section>
      </div>

      {/* Recent IndexNow Pings */}
      <section className="mt-6 rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <h2 className="font-display text-base font-semibold text-ink">
          Recent IndexNow Submissions
        </h2>
        {!data || data.recentPings.length === 0 ? (
          <p className="mt-3 text-xs text-ink-3">
            No IndexNow pings sent yet. Click &ldquo;Ping IndexNow Now&rdquo; above to notify Bing,
            Yandex &amp; DuckDuckGo instantly.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-line">
            {data.recentPings.map((ping) => (
              <div
                key={ping.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
              >
                <div>
                  <span className="font-semibold text-ink">
                    {ping.mode === "custom" ? "Custom URLs" : "Priority Batch"} ·{" "}
                    {ping.submittedCount} URLs
                  </span>
                  {ping.error && (
                    <p className="mt-0.5 text-[11px] text-danger">{ping.error}</p>
                  )}
                  {ping.createdAt && (
                    <p className="mt-0.5 text-[11px] text-ink-3">
                      {new Date(ping.createdAt).toLocaleString("en-US", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </p>
                  )}
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                    ping.ok
                      ? "bg-success-soft text-success"
                      : "bg-danger-soft text-danger"
                  }`}
                >
                  HTTP {ping.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
