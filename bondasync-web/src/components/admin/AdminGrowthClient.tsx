"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  Download,
  ExternalLink,
  Image as ImageIcon,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { AdminPushClient } from "../AdminPushClient";

interface ViralCandidate {
  channel: string;
  messageId: number;
  title: string;
  priceETB: number | null;
  location: string | null;
  image: string | null;
  priceDropPercent: number | null;
  dealPercentBelowMedian: number | null;
  storyPosterUrl: string;
  squarePosterUrl: string;
  productUrl: string;
}

interface AlertWatcherRow {
  keyword: string;
  watchers: number;
  avgMaxPriceETB: number | null;
}

export function AdminGrowthClient() {
  const [viralCandidates, setViralCandidates] = useState<ViralCandidate[]>([]);
  const [alertLeaderboard, setAlertLeaderboard] = useState<AlertWatcherRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadGrowth = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/growth", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as {
        viralCandidates?: ViralCandidate[];
        alertLeaderboard?: AlertWatcherRow[];
      };
      setViralCandidates(json.viralCandidates ?? []);
      setAlertLeaderboard(json.alertLeaderboard ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGrowth();
  }, [loadGrowth]);

  return (
    <div>
      {/* Existing Web Push + Telegram Daily Deals Broadcaster (100% preserved) */}
      <AdminPushClient />

      <div className="mx-auto max-w-7xl space-y-6 px-4 pb-10 sm:px-6">
        {/* HuluTera Viral Studio — $0 Auto Deal Card Generator (Mission 25) */}
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>$0 Viral Deal Card Studio</span>
              </div>
              <h2 className="mt-0.5 font-display text-lg font-semibold text-ink">
                1-Click TikTok Story &amp; Telegram Deal Posters
              </h2>
              <p className="mt-0.5 text-xs text-ink-2">
                Auto-rendered on your server using Satori (<code className="rounded bg-surface-2 px-1">next/og</code>) — zero Canva needed. Download and post directly to TikTok, WhatsApp Status, or <code className="rounded bg-surface-2 px-1">@HuluTeraDeals</code>.
              </p>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => void loadGrowth()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 text-xs font-semibold text-ink hover:border-line-strong"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              Refresh Picks
            </button>
          </div>

          {viralCandidates.length === 0 ? (
            <p className="py-8 text-center text-xs text-ink-3">
              {loading ? "Selecting today's hottest deals…" : "No visual deal candidates available right now."}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {viralCandidates.map((deal) => (
                <article
                  key={`${deal.channel}-${deal.messageId}`}
                  className="flex flex-col justify-between overflow-hidden rounded-2xl border border-line bg-canvas"
                >
                  <div>
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-2">
                      {deal.image ? (
                        <img
                          src={deal.image}
                          alt={deal.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-ink-3">
                          <ImageIcon className="h-6 w-6" aria-hidden="true" />
                        </div>
                      )}
                      {(deal.priceDropPercent || deal.dealPercentBelowMedian) && (
                        <span className="absolute left-2 top-2 rounded-full bg-brand px-2.5 py-0.5 text-[10px] font-bold text-accent-ink">
                          {deal.priceDropPercent
                            ? `-${deal.priceDropPercent}% Drop`
                            : `${deal.dealPercentBelowMedian}% Below Market`}
                        </span>
                      )}
                    </div>
                    <div className="p-3">
                      <p className="font-display text-sm font-bold tabular-nums text-ink">
                        {deal.priceETB !== null
                          ? `${deal.priceETB.toLocaleString("en-US")} ETB`
                          : "Price on request"}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-xs font-medium text-ink-2">
                        {deal.title}
                      </p>
                      <Link
                        href={deal.productUrl}
                        target="_blank"
                        className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:underline"
                      >
                        @{deal.channel}
                        <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 border-t border-line/70 p-2.5">
                    <a
                      href={deal.storyPosterUrl}
                      download={`hulutera-story-${deal.channel}-${deal.messageId}.png`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-9 flex-1 items-center justify-center gap-1 rounded-lg bg-accent px-2 text-[11px] font-semibold text-accent-ink hover:bg-accent-hover"
                    >
                      <Download className="h-3 w-3" aria-hidden="true" />
                      Story 9:16
                    </a>
                    <a
                      href={deal.squarePosterUrl}
                      download={`hulutera-square-${deal.channel}-${deal.messageId}.png`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-9 flex-1 items-center justify-center gap-1 rounded-lg border border-line bg-surface px-2 text-[11px] font-semibold text-ink hover:border-line-strong"
                    >
                      <Download className="h-3 w-3" aria-hidden="true" />
                      Square 1:1
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Telegram /alert Keyword Watchers Leaderboard (Mission 24) */}
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-ink">
                Active Telegram <code className="rounded bg-surface-2 px-1 text-xs">/alert</code> Watchers Leaderboard
              </h2>
              <p className="mt-0.5 text-xs text-ink-2">
                Exact products and ETB budgets Ethiopian buyers asked <code className="rounded bg-surface-2 px-1">@HuluTeraBot</code> to notify them about.
              </p>
            </div>
            <Bell className="h-4 w-4 text-accent" aria-hidden="true" />
          </div>

          {alertLeaderboard.length === 0 ? (
            <p className="py-6 text-xs text-ink-3">
              Buyer alert subscriptions from <code className="font-mono">@HuluTeraBot</code> appear here automatically.
            </p>
          ) : (
            <div className="divide-y divide-line/70">
              {alertLeaderboard.map((row) => (
                <div
                  key={row.keyword}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <span className="font-semibold text-ink">{row.keyword}</span>
                  <div className="flex items-center gap-3 tabular-nums text-ink-2">
                    {row.avgMaxPriceETB !== null && (
                      <span>Avg budget: ≤ {row.avgMaxPriceETB.toLocaleString("en-US")} ETB</span>
                    )}
                    <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-semibold text-accent">
                      {row.watchers} watcher{row.watchers > 1 ? "s" : ""}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
