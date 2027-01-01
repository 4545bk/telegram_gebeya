"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  BellRing,
  Eye,
  Globe,
  MapPin,
  MousePointerClick,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { AdminNavBar } from "./AdminNavBar";

interface AnalyticsResponse {
  ok: boolean;
  traffic30d: {
    shopViews: number;
    productViews: number;
    telegramClicks: number;
    ctrPercent: number;
  };
  dailySeries: Array<{
    date: string;
    shopViews: number;
    productViews: number;
    telegramClicks: number;
  }>;
  topShops: Array<{
    channel: string;
    shopViews: number;
    productViews: number;
    telegramClicks: number;
  }>;
  visitorGeo: Array<{
    country: string;
    city: string;
    events: number;
  }>;
  topSearches?: Array<{
    query: string;
    searches: number;
    zeroResults: number;
  }>;
  zeroResultSearches?: Array<{
    query: string;
    searches: number;
    zeroResults: number;
  }>;
  utmCampaigns?: Array<{
    source: string;
    medium: string;
    campaign: string;
    views: number;
    clicks: number;
  }>;
  growth: {
    pushSubscribers: number;
    telegramAlerts: number;
    totalOffers: number;
    openReports: number;
  };
  catalog: {
    totalShops: number;
    totalProducts: number;
    pricedCount: number;
    aiEnrichedCount: number;
    vectorEmbeddedCount: number;
    supplyByCity: Array<{ city: string; count: number }>;
    supplyByCategory: Array<{ category: string; count: number }>;
  };
}

export function AdminAnalyticsClient() {
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/analytics", { cache: "no-store" });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setError(json.error || `Failed to load analytics (${res.status}).`);
        return;
      }
      setData((await res.json()) as AnalyticsResponse);
    } catch {
      setError("Network error while loading analytics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const maxDailyTotal = Math.max(
    1,
    ...(data?.dailySeries.map(
      (d) => d.shopViews + d.productViews + d.telegramClicks
    ) ?? [1])
  );
  const maxCitySupply = Math.max(
    1,
    ...(data?.catalog.supplyByCity.map((c) => c.count) ?? [1])
  );

  const totalViews30 = data
    ? data.traffic30d.shopViews + data.traffic30d.productViews
    : 0;
  const aiPercent =
    data && data.catalog.totalProducts > 0
      ? Math.round((data.catalog.aiEnrichedCount / data.catalog.totalProducts) * 100)
      : 0;
  const vectorPercent =
    data && data.catalog.totalProducts > 0
      ? Math.round((data.catalog.vectorEmbeddedCount / data.catalog.totalProducts) * 100)
      : 0;

  return (
    <main id="main-content" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-accent">Executive Intelligence</p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Traffic, Geo &amp; Supply Analytics
          </h1>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void loadAnalytics()}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Refresh
        </button>
      </div>

      <AdminNavBar active="analytics" />

      {error && (
        <div
          role="alert"
          className="mb-6 rounded-2xl border border-danger/30 bg-danger-soft p-4 text-xs font-medium text-danger"
        >
          {error}
        </div>
      )}

      {/* Executive KPI Strip */}
      <section
        aria-label="30-day marketplace KPIs"
        className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4"
      >
        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-2">
            <Eye className="h-4 w-4 text-accent" aria-hidden="true" />
            30d Shop &amp; Item Views
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-ink">
            {data ? totalViews30.toLocaleString("en-US") : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-3 tabular-nums">
            {data
              ? `${data.traffic30d.productViews} product · ${data.traffic30d.shopViews} shop`
              : "Loading…"}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-2">
            <MousePointerClick className="h-4 w-4 text-accent" aria-hidden="true" />
            30d Telegram Clicks
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-ink">
            {data ? data.traffic30d.telegramClicks.toLocaleString("en-US") : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-3 tabular-nums">
            {data ? `${data.traffic30d.ctrPercent}% view-to-deal CTR` : "Loading…"}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-2">
            <BellRing className="h-4 w-4 text-accent" aria-hidden="true" />
            Buyer Retention
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-ink">
            {data
              ? (
                  data.growth.pushSubscribers + data.growth.telegramAlerts
                ).toLocaleString("en-US")
              : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-3 tabular-nums">
            {data
              ? `${data.growth.pushSubscribers} push · ${data.growth.telegramAlerts} bot alerts`
              : "Loading…"}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-2">
            <Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />
            AI &amp; Vector Coverage
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-ink">
            {data ? `${aiPercent}%` : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-3 tabular-nums">
            {data
              ? `${vectorPercent}% BGE-M3 vectors · ${data.growth.totalOffers} offers`
              : "Loading…"}
          </p>
        </div>
      </section>

      {/* 14-Day Activity Chart */}
      <section className="mb-6 rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-ink">
              14-Day Traffic &amp; Buyer Intent (Addis Ababa Time)
            </h2>
            <p className="mt-0.5 text-xs text-ink-2">
              Combined daily product views, shop visits, and outbound Telegram deal clicks.
            </p>
          </div>
          <Activity className="h-5 w-5 text-accent" aria-hidden="true" />
        </div>

        <div className="grid grid-cols-14 items-end gap-1.5 pt-2 sm:gap-2" style={{ gridTemplateColumns: "repeat(14, minmax(0, 1fr))" }}>
          {(data?.dailySeries ?? []).map((day) => {
            const total = day.shopViews + day.productViews + day.telegramClicks;
            const heightPct = Math.max(6, Math.round((total / maxDailyTotal) * 100));
            return (
              <div
                key={day.date}
                title={`${day.date}: ${day.productViews} product views, ${day.shopViews} shop views, ${day.telegramClicks} Telegram clicks`}
                className="flex flex-col items-center gap-1.5"
              >
                <span className="text-[10px] font-semibold tabular-nums text-ink-3">
                  {total > 0 ? total : ""}
                </span>
                <div className="flex h-32 w-full items-end rounded-lg bg-surface-2 p-0.5">
                  <div
                    className={`w-full rounded-md transition-all ${
                      total > 0 ? "bg-accent" : "bg-line/50"
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
                <span className="text-[10px] tabular-nums text-ink-3">
                  {day.date.slice(5)}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Two-Column Breakdown: Top Shops + Visitor Geo */}
      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-ink">
              Top 10 Shops (30-Day Buyer Clicks)
            </h2>
            <BarChart3 className="h-4 w-4 text-accent" aria-hidden="true" />
          </div>
          {!data || data.topShops.length === 0 ? (
            <p className="text-xs text-ink-3">
              Buyer view and click rankings populate automatically as shoppers browse HuluTera.
            </p>
          ) : (
            <div className="divide-y divide-line">
              {data.topShops.map((shop) => (
                <div
                  key={shop.channel}
                  className="flex items-center justify-between gap-3 py-2.5 text-xs"
                >
                  <Link
                    href={`/s/${encodeURIComponent(shop.channel)}`}
                    className="truncate font-semibold text-ink hover:text-accent"
                  >
                    @{shop.channel}
                  </Link>
                  <div className="flex shrink-0 items-center gap-3 tabular-nums text-ink-2">
                    <span>{shop.productViews + shop.shopViews} views</span>
                    <span className="rounded-full bg-accent-soft px-2 py-0.5 font-semibold text-accent">
                      {shop.telegramClicks} clicks
                    </span>
                    <span className="text-[11px] font-semibold text-ink-3">
                      {shop.productViews + shop.shopViews > 0
                        ? `${Math.round((shop.telegramClicks / (shop.productViews + shop.shopViews)) * 1000) / 10}%`
                        : "0%"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-ink">
              Visitor Geography (Edge IP Telemetry)
            </h2>
            <Globe className="h-4 w-4 text-accent" aria-hidden="true" />
          </div>
          {!data || data.visitorGeo.length === 0 ? (
            <p className="text-xs text-ink-3">
              Real-time city and country breakdown appears automatically as visitors interact
              on <code className="font-mono text-ink">hulutera.com</code> (captured via Vercel
              Edge geo headers with zero PII stored).
            </p>
          ) : (
            <div className="divide-y divide-line">
              {data.visitorGeo.map((row) => (
                <div
                  key={`${row.country}-${row.city}`}
                  className="flex items-center justify-between gap-3 py-2.5 text-xs"
                >
                  <span className="font-semibold text-ink">
                    {row.city}{" "}
                    <span className="font-normal text-ink-3">({row.country})</span>
                  </span>
                  <span className="rounded-full bg-surface-2 px-2.5 py-0.5 font-semibold tabular-nums text-ink">
                    {row.events} events
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Search Demand & Zero-Result Goldmine (Mission 22) */}
      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <h2 className="font-display text-base font-semibold text-ink">
            Top 20 Buyer Searches (30d)
          </h2>
          <p className="mt-0.5 text-xs text-ink-2">
            What Ethiopian shoppers are actively typing into HuluTera right now.
          </p>
          {!data?.topSearches || data.topSearches.length === 0 ? (
            <p className="mt-4 text-xs text-ink-3">
              Search queries appear here automatically as buyers search across web, mobile, and Telegram Mini App.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-line">
              {data.topSearches.map((row) => (
                <div
                  key={row.query}
                  className="flex items-center justify-between gap-3 py-2 text-xs"
                >
                  <span className="truncate font-semibold text-ink">{row.query}</span>
                  <div className="flex shrink-0 items-center gap-2 tabular-nums">
                    <span className="rounded-full bg-surface-2 px-2 py-0.5 font-semibold text-ink">
                      {row.searches}x
                    </span>
                    {row.zeroResults > 0 && (
                      <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger">
                        {row.zeroResults} zero-hit
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <h2 className="font-display text-base font-semibold text-ink">
            Zero-Result Demand Goldmine (Unmet Supply)
          </h2>
          <p className="mt-0.5 text-xs text-ink-2">
            Buyers searched for these items and found 0 results — recruit Telegram channels selling these first!
          </p>
          {!data?.zeroResultSearches || data.zeroResultSearches.length === 0 ? (
            <p className="mt-4 text-xs text-ink-3">
              Zero-result demand gaps will appear here automatically whenever a buyer searches for something not yet indexed.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-line">
              {data.zeroResultSearches.map((row) => (
                <div
                  key={row.query}
                  className="flex items-center justify-between gap-3 py-2 text-xs"
                >
                  <span className="truncate font-semibold text-ink">{row.query}</span>
                  <span className="rounded-full bg-danger-soft px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-danger">
                    {row.zeroResults} missed searches
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* UTM Campaign & Referral Source Attribution (Mission 29) */}
      <section className="mb-6 rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <h2 className="font-display text-base font-semibold text-ink">
          UTM Campaign &amp; Referral Attribution (30d · Zero Cookies)
        </h2>
        <p className="mt-0.5 text-xs text-ink-2">
          Tracks traffic from TikTok bios, <code className="rounded bg-surface-2 px-1">@HuluTeraDeals</code> broadcasts, Google search, and partner referrals via first-party sessionStorage.
        </p>
        {!data?.utmCampaigns || data.utmCampaigns.length === 0 ? (
          <p className="mt-4 text-xs text-ink-3">
            Campaign attribution rows populate automatically when visitors arrive with <code className="font-mono">?utm_source=tiktok</code> or from external referrers.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-line">
            {data.utmCampaigns.map((row) => (
              <div
                key={`${row.source}-${row.medium}-${row.campaign}`}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-semibold text-accent">
                    {row.source}
                  </span>
                  <span className="text-ink-2">{row.medium}</span>
                  {row.campaign !== "none" && (
                    <span className="font-mono text-[11px] text-ink-3">
                      {row.campaign}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 tabular-nums text-ink-2">
                  <span>{row.views} views</span>
                  <span className="font-semibold text-ink">{row.clicks} clicks</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Supply by Ethiopian City */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-ink">
              Live Marketplace Supply by Ethiopian City
            </h2>
            <p className="mt-0.5 text-xs text-ink-2">
              {data
                ? `${data.catalog.totalProducts.toLocaleString("en-US")} active listings across ${data.catalog.totalShops} shops (${data.catalog.pricedCount} with explicit ETB prices)`
                : "Loading catalog supply…"}
            </p>
          </div>
          <MapPin className="h-4 w-4 text-accent" aria-hidden="true" />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(data?.catalog.supplyByCity ?? []).map((entry) => {
            const widthPct = Math.max(4, Math.round((entry.count / maxCitySupply) * 100));
            return (
              <div key={entry.city} className="rounded-xl border border-line bg-surface-2 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink">{entry.city}</span>
                  <span className="font-bold tabular-nums text-accent">
                    {entry.count}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-line/60">
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
