"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Archive,
  CheckCircle2,
  ExternalLink,
  Pin,
  RefreshCw,
  Search,
  ShieldAlert,
  Tag,
} from "lucide-react";

type ListingsTab = "scam" | "bait" | "sold" | "por" | "search";

interface ModerationItem {
  id: string;
  channel: string;
  messageId: number;
  title: string;
  category: string;
  postType: string;
  priceETB: number | null;
  status: "available" | "sold";
  pinned: boolean;
  scamReports: number;
  soldReports: number;
  underReview: boolean;
  image: string | null;
  postedAt: string | null;
}

interface ListingsResponse {
  ok: boolean;
  tab: ListingsTab;
  counts: {
    scam: number;
    bait: number;
    sold: number;
    por: number;
  };
  items: ModerationItem[];
}

export function AdminListingsClient() {
  const [tab, setTab] = useState<ListingsTab>("scam");
  const [searchQuery, setSearchQuery] = useState("");
  const [data, setData] = useState<ListingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadListings = useCallback(
    async (activeTab: ListingsTab, q: string) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ tab: activeTab });
        if (activeTab === "search" && q.trim()) {
          params.set("q", q.trim());
        }
        const res = await fetch(`/api/admin/listings?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          const json = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(json.error ?? `HTTP ${res.status}`);
        }
        setData((await res.json()) as ListingsResponse);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load listings.");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadListings(tab, searchQuery);
  }, [tab, loadListings]); // eslint-disable-line react-hooks/exhaustive-deps

  const mutateListing = async (
    item: ModerationItem,
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    setBusyId(item.id);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/admin/listings/${encodeURIComponent(item.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setFeedback(json.error ?? "Moderation action failed.");
        return;
      }
      setFeedback(successMsg);
      await loadListings(tab, searchQuery);
    } finally {
      setBusyId(null);
    }
  };

  const tabs: Array<{ id: ListingsTab; label: string; count?: number }> = [
    { id: "scam", label: "Open Scam Reports", count: data?.counts.scam },
    { id: "bait", label: "Bait-Price Outliers", count: data?.counts.bait },
    { id: "sold", label: "User Sold Reports", count: data?.counts.sold },
    { id: "por", label: "Price on Request", count: data?.counts.por },
    { id: "search", label: "Search All Catalog" },
  ];

  return (
    <main id="main-content" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-accent">Trust &amp; Quality</p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Catalog &amp; Safety Moderation
          </h1>
          <p className="mt-1 text-xs text-ink-2">
            Triage buyer scam flags, bait-price outliers, sold reports, and pin or archive any listing in 1 click.
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void loadListings(tab, searchQuery)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink hover:border-line-strong"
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

      {/* Tabs & Search */}
      <div className="mb-5 space-y-3 rounded-2xl border border-line bg-surface p-3.5">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "border-accent bg-accent text-accent-ink"
                    : "border-line bg-surface-2 text-ink-2 hover:text-ink"
                }`}
              >
                <span>{t.label}</span>
                {typeof t.count === "number" && (
                  <span
                    className={`rounded-full px-1.5 text-[10px] tabular-nums ${
                      active
                        ? "bg-accent-ink/20 text-accent-ink"
                        : t.id === "scam" && t.count > 0
                          ? "bg-danger-soft text-danger"
                          : "bg-surface text-ink-3"
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {tab === "search" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadListings("search", searchQuery);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search listing title or @channel handle…"
                className="min-h-10 w-full rounded-xl border border-line bg-surface-2 pl-9 pr-3 text-xs text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="inline-flex min-h-10 items-center rounded-xl bg-accent px-4 text-xs font-semibold text-accent-ink hover:bg-accent-hover"
            >
              Search
            </button>
          </form>
        )}
      </div>

      {/* Items List */}
      {!data || data.items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-14 text-center">
          <ShieldAlert className="mx-auto h-7 w-7 text-accent" aria-hidden="true" />
          <p className="mt-2 font-display text-base font-semibold text-ink">
            {loading ? "Scanning catalog…" : "Queue is clean!"}
          </p>
          <p className="mt-1 text-xs text-ink-2">
            No items need moderation under this filter right now.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {data.items.map((item) => {
            const busy = busyId === item.id;
            return (
              <article
                key={item.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-line bg-surface-2">
                    {item.image ? (
                      <img
                        src={item.image}
                        alt=""
                        width={56}
                        height={56}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[10px] font-bold text-ink-3">
                        NO IMG
                      </div>
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/p/${encodeURIComponent(item.channel)}/${item.messageId}`}
                        target="_blank"
                        className="truncate font-semibold text-sm text-ink hover:text-accent"
                      >
                        {item.title}
                      </Link>
                      {item.pinned && (
                        <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[10px] font-semibold text-gold">
                          Pinned
                        </span>
                      )}
                      {item.status === "sold" && (
                        <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-semibold text-ink-3">
                          Sold
                        </span>
                      )}
                      {item.scamReports > 0 && (
                        <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger tabular-nums">
                          {item.scamReports} scam report{item.scamReports > 1 ? "s" : ""}
                        </span>
                      )}
                      {item.soldReports > 0 && (
                        <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[10px] font-bold text-gold tabular-nums">
                          {item.soldReports} sold report{item.soldReports > 1 ? "s" : ""}
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-ink-2 tabular-nums">
                      <Link
                        href={`/admin/shops`}
                        className="font-semibold text-ink hover:text-accent"
                      >
                        @{item.channel}
                      </Link>
                      <span className="font-semibold text-ink">
                        {item.priceETB !== null
                          ? `${item.priceETB.toLocaleString("en-US")} ETB`
                          : "Price on request"}
                      </span>
                      <span className="capitalize text-ink-3">{item.category}</span>
                      <span className="text-ink-3">#{item.messageId}</span>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void mutateListing(
                        item,
                        {
                          action: "set_status",
                          status: item.status === "sold" ? "available" : "sold",
                        },
                        `Marked @${item.channel}/${item.messageId} as ${
                          item.status === "sold" ? "available" : "sold"
                        }.`
                      )
                    }
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-line bg-surface-2 px-2.5 text-xs font-semibold text-ink hover:border-line-strong disabled:opacity-50"
                  >
                    <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.status === "sold" ? "Mark Available" : "Mark Sold"}
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void mutateListing(
                        item,
                        { action: "set_pinned", pinned: !item.pinned },
                        `${item.pinned ? "Unpinned" : "Pinned"} @${item.channel}/${item.messageId}.`
                      )
                    }
                    className={`inline-flex min-h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold disabled:opacity-50 ${
                      item.pinned
                        ? "border-gold/50 bg-gold-soft text-gold"
                        : "border-line bg-surface-2 text-ink-2 hover:text-ink"
                    }`}
                  >
                    <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.pinned ? "Unpin" : "Pin"}
                  </button>

                  {(item.scamReports > 0 || item.underReview || item.soldReports > 0) && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void mutateListing(
                          item,
                          { action: "dismiss_report" },
                          `Cleared flags on @${item.channel}/${item.messageId}.`
                        )
                      }
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-accent/40 bg-accent-soft px-2.5 text-xs font-semibold text-accent disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Dismiss
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void mutateListing(
                        item,
                        { action: "archive" },
                        `Archived @${item.channel}/${item.messageId} from public catalog.`
                      )
                    }
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-danger/30 bg-danger-soft px-2.5 text-xs font-semibold text-danger hover:bg-danger hover:text-accent-ink disabled:opacity-50"
                  >
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    Archive
                  </button>

                  <Link
                    href={`/p/${encodeURIComponent(item.channel)}/${item.messageId}`}
                    target="_blank"
                    title="View live product page"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface-2 text-ink-2 hover:text-ink"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
