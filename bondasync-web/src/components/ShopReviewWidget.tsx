"use client";

import { useEffect, useState } from "react";
import { Loader2, Star } from "lucide-react";
import { useLanguage } from "./LanguageProvider";

interface ReviewItem {
  id: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

interface ShopReviewWidgetProps {
  channel: string;
}

/**
 * Mission 43: Real buyer shop ratings & reviews widget.
 * Populates verified MongoDB `shop_reviews` which power real Google `aggregateRating`
 * rich stars on product pages (zero fake ratings).
 */
export function ShopReviewWidget({ channel }: ShopReviewWidgetProps) {
  const { locale } = useLanguage();
  const isAm = locale === "am";

  const [ratingValue, setRatingValue] = useState<number | null>(null);
  const [reviewCount, setReviewCount] = useState(0);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [openForm, setOpenForm] = useState(false);

  const [stars, setStars] = useState(5);
  const [authorName, setAuthorName] = useState("");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/reviews?channel=${encodeURIComponent(channel)}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setRatingValue(typeof data.ratingValue === "number" ? data.ratingValue : null);
        setReviewCount(typeof data.reviewCount === "number" ? data.reviewCount : 0);
        setReviews(Array.isArray(data.recentReviews) ? data.recentReviews : []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [channel]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || comment.trim().length < 4) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          rating: stars,
          authorName: authorName.trim() || undefined,
          comment: comment.trim(),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        summary?: {
          ratingValue: number;
          reviewCount: number;
          recentReviews: ReviewItem[];
        };
      };
      if (!res.ok) {
        setFeedback(json.error ?? "Failed to submit review.");
        return;
      }
      if (json.summary) {
        setRatingValue(json.summary.ratingValue);
        setReviewCount(json.summary.reviewCount);
        setReviews(json.summary.recentReviews);
      }
      setComment("");
      setOpenForm(false);
      setFeedback(isAm ? "ግምገማዎ ተመዝግቧል! እናመሰግናለን።" : "Thank you! Your review has been published.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label={isAm ? "የገዢ ግምገማዎች" : "Buyer shop reviews"}
      className="mt-4 rounded-xl border border-line bg-surface p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Star className="h-4 w-4 fill-gold text-gold" aria-hidden="true" />
          <span className="text-xs font-bold text-ink">
            {ratingValue !== null
              ? `${ratingValue.toFixed(1)} / 5 (${reviewCount} ${
                  isAm ? "ግምገማ" : reviewCount === 1 ? "review" : "reviews"
                })`
              : isAm
                ? `ስለ @${channel} ግምገማ ይስጡ`
                : `Rate @${channel}`}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setOpenForm((v) => !v)}
          className="rounded-full border border-line bg-surface-2 px-3 py-1 text-[11px] font-semibold text-ink hover:border-line-strong"
        >
          {openForm
            ? isAm
              ? "ዝጋ"
              : "Close"
            : isAm
              ? "ግምገማ ጻፍ"
              : "Write a review"}
        </button>
      </div>

      {feedback && (
        <p className="mt-2 text-xs font-medium text-accent">{feedback}</p>
      )}

      {openForm && (
        <form onSubmit={(e) => void handleSubmit(e)} className="mt-3 space-y-2.5 border-t border-line/70 pt-3">
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                aria-label={`${n} stars`}
                onClick={() => setStars(n)}
                className="p-1"
              >
                <Star
                  className={`h-5 w-5 ${
                    n <= stars ? "fill-gold text-gold" : "text-line-strong"
                  }`}
                />
              </button>
            ))}
          </div>

          <input
            type="text"
            value={authorName}
            onChange={(e) => setAuthorName(e.target.value)}
            placeholder={isAm ? "ስምዎ (አማራጭ)" : "Your name (optional)"}
            className="min-h-9 w-full rounded-lg border border-line bg-surface-2 px-3 text-xs text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
          />

          <textarea
            rows={2}
            required
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={
              isAm
                ? "ስለ ዋጋ፣ ፈጣን ምላሽ ወይም የእቃ ጥራት ያጋሩ…"
                : "Share your experience with price accuracy, response speed, or delivery…"
            }
            className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
          />

          <button
            type="submit"
            disabled={busy || comment.trim().length < 4}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-50"
          >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            {isAm ? "ግምገማ ላክ" : "Submit Review"}
          </button>
        </form>
      )}

      {reviews.length > 0 && (
        <ul className="mt-3 space-y-2 border-t border-line/70 pt-3">
          {reviews.slice(0, 3).map((r) => (
            <li key={r.id} className="text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-ink">{r.authorName}</span>
                <span className="text-[11px] font-semibold tabular-nums text-gold">
                  {"★".repeat(r.rating)}
                </span>
              </div>
              <p className="mt-0.5 text-ink-2">{r.comment}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
