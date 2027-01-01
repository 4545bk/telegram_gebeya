"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, ImageOff, Loader2, Scale, Send, Sparkles, X } from "lucide-react";
import type { ConciergeResult } from "@/lib/concierge";
import { recordSearchTasteSignal } from "@/lib/taste";
import { formatETB } from "./categories";
import { useCity } from "./CityProvider";
import { useCompare } from "./CompareProvider";
import { Dialog } from "./Dialog";
import { useLanguage } from "./LanguageProvider";
import { SECTOR_META } from "./sectors";

const QUICK_PROMPTS = [
  "iPhone or Samsung under 70k",
  "Full-time jobs in Addis",
  "Fully funded scholarships",
  "ጫማ under 4000",
];

export function GebeyaConcierge() {
  const { locale } = useLanguage();
  const { city } = useCity();
  const { toggleCompare, isComparing, setDrawerOpen: setCompareOpen } = useCompare();
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ConciergeResult | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const handleClose = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => {
      inputRef.current?.focus({ preventScroll: true });
    }, 60);
    return () => clearTimeout(id);
  }, [open]);

  const ask = useCallback(async (text: string) => {
    const clean = text.trim();
    if (clean.length < 2) return;
    setPrompt(clean);
    setLoading(true);
    setError(null);
    recordSearchTasteSignal(clean);

    try {
      const res = await fetch("/api/ai/concierge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: clean, locale, city }),
      });
      const data = (await res.json()) as ConciergeResult & { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Unable to answer right now.");
        return;
      }
      setResult(data);
    } catch {
      setError("Network error contacting HuluTera AI.");
    } finally {
      setLoading(false);
    }
  }, [locale, city]);

  useEffect(() => {
    const onOpenAi = (event: Event) => {
      const custom = event as CustomEvent<{ prompt?: string }>;
      setOpen(true);
      if (custom.detail?.prompt && custom.detail.prompt.trim().length >= 2) {
        void ask(custom.detail.prompt);
      }
    };
    window.addEventListener("tg:open-ai", onOpenAi);
    return () => window.removeEventListener("tg:open-ai", onOpenAi);
  }, [ask]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-accent/35 bg-accent-soft px-4 text-xs font-semibold text-accent transition-colors hover:bg-accent hover:text-accent-ink"
      >
        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{locale === "am" ? "ሁሉ ተራ AI ጠይቅ" : "Ask HuluTera AI"}</span>
      </button>

      <Dialog
        open={open}
        onClose={handleClose}
        labelledBy="concierge-title"
        size="lg"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="concierge-title"
                className="font-display text-lg font-semibold text-ink"
              >
                {locale === "am" ? "ሁሉ ተራ AI ረዳት" : "HuluTera AI Advisor"}
              </h2>
              <p className="text-xs text-ink-2">
                {locale === "am"
                  ? "በአማርኛ ወይም በእንግሊዝኛ የሚፈልጉትን ይጠይቁ"
                  : "Ask in English or Amharic across shops, jobs, scholarships & rentals"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close Gebeya AI"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-ink-2 hover:bg-surface-2 hover:text-ink"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ask(prompt);
            }}
            className="flex gap-2"
          >
            <label htmlFor="concierge-input" className="sr-only">
              Ask Gebeya AI what you are looking for
            </label>
            <input
              ref={inputRef}
              id="concierge-input"
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder='e.g. "Laptop in Bole under 50k" or "Remote jobs"'
              className="min-h-12 flex-1 rounded-xl border border-line bg-surface-2 px-4 text-base text-ink placeholder:text-ink-3 outline-none focus:border-accent focus:bg-surface focus-visible:outline-none sm:text-sm"
            />
            <button
              type="submit"
              disabled={loading || prompt.trim().length < 2}
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-55"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">Ask</span>
            </button>
          </form>

          {/* 1-Tap Prompt Chips */}
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => void ask(qp)}
                className="inline-flex min-h-10 items-center rounded-full border border-line bg-surface-2 px-3 text-xs font-medium text-ink-2 transition-colors hover:border-accent hover:text-accent"
              >
                {qp}
              </button>
            ))}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-xs font-medium text-danger"
            >
              {error}
            </div>
          )}

          {result && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-accent/25 bg-accent-soft/50 p-4">
                <p className="text-sm font-medium leading-relaxed text-ink">
                  {result.summary}
                </p>

                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                  {result.intent.sector !== "all" && (
                    <span className="rounded-full bg-surface px-2.5 py-0.5 font-semibold text-ink">
                      Sector: {SECTOR_META[result.intent.sector].label}
                    </span>
                  )}
                  {result.intent.location && (
                    <span className="rounded-full bg-surface px-2.5 py-0.5 font-semibold text-ink">
                      Area: {result.intent.location}
                    </span>
                  )}
                  {result.intent.maxPrice && (
                    <span className="rounded-full bg-surface px-2.5 py-0.5 font-semibold text-ink tabular-nums">
                      Max: {formatETB(result.intent.maxPrice)}
                    </span>
                  )}
                  {result.intent.mode && (
                    <span className="rounded-full bg-surface px-2.5 py-0.5 font-semibold text-ink">
                      Mode: {result.intent.mode}
                    </span>
                  )}
                  {result.aiProvider && result.aiProvider !== "deterministic" && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 font-semibold text-accent">
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      Live AI Advisor
                    </span>
                  )}
                </div>

                {result.followUps && result.followUps.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-accent/15 pt-2.5">
                    {result.followUps.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => void ask(chip)}
                        className="inline-flex min-h-8 items-center rounded-full border border-accent/30 bg-surface px-2.5 text-[11px] font-semibold text-accent transition-colors hover:bg-accent hover:text-accent-ink"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {result.items.length > 0 && (
                <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {result.items.map((item) => {
                    const postType = item.postType ?? "product";
                    const Icon = SECTOR_META[postType].icon;
                    return (
                      <li key={item.id}>
                        <Link
                          href={`/p/${encodeURIComponent(item.channel)}/${item.messageId}`}
                          onClick={() => setOpen(false)}
                          className="group flex items-center gap-3 rounded-2xl border border-line bg-surface p-2.5 transition-shadow hover:shadow-card"
                        >
                          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-surface-2">
                            {item.images[0] ? (
                              <img
                                src={item.images[0]}
                                alt={item.title}
                                width={64}
                                height={64}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : postType !== "product" ? (
                              <div className="flex h-full w-full items-center justify-center bg-accent-soft text-accent">
                                <Icon className="h-5 w-5" aria-hidden="true" />
                              </div>
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-ink-3">
                                <ImageOff className="h-4 w-4" aria-hidden="true" />
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold text-ink tabular-nums">
                              {item.priceETB !== null
                                ? formatETB(item.priceETB)
                                : SECTOR_META[postType].emptyPriceLabel}
                            </p>
                            <p className="mt-0.5 line-clamp-1 text-xs font-medium text-ink group-hover:text-accent">
                              {item.title}
                            </p>
                            <p
                              className="mt-0.5 truncate text-[11px] text-ink-3"
                              translate="no"
                            >
                              @{item.channel}
                              {item.location ? ` · ${item.location}` : ""}
                            </p>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}

              {result.totalMatches > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {result.items.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => {
                        for (const pick of result.items.slice(0, 3)) {
                          if (!isComparing(pick.id)) {
                            toggleCompare(pick);
                          }
                        }
                        setOpen(false);
                        setCompareOpen(true);
                      }}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-4 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
                    >
                      <Scale className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                      Compare top {Math.min(3, result.items.length)} picks
                    </button>
                  )}
                  <Link
                    href={result.searchUrl}
                    onClick={() => setOpen(false)}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-semibold text-accent-ink hover:bg-accent-hover"
                  >
                    View all {result.totalMatches} matches
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>
      </Dialog>
    </>
  );
}
