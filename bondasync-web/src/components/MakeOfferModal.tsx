"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, Handshake, Loader2, X } from "lucide-react";
import type { CatalogItem } from "@/lib/listings";
import { haptic, openExternal } from "@/lib/telegram";
import { trackEvent } from "@/lib/track-client";
import { formatETB } from "./categories";

interface MakeOfferModalProps {
  open: boolean;
  item: CatalogItem;
  onClose: () => void;
}

export function MakeOfferModal({ open, item, onClose }: MakeOfferModalProps) {
  const defaultSuggested =
    typeof item.priceETB === "number" && item.priceETB >= 200
      ? Math.round((item.priceETB * 0.9) / 50) * 50
      : item.priceETB ?? "";

  const [offeredPrice, setOfferedPrice] = useState(
    defaultSuggested !== "" ? String(defaultSuggested) : ""
  );
  const [buyerContact, setBuyerContact] = useState("");
  const [buyerName, setBuyerName] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{
    offerId: string;
    telegramDeepLink: string;
    notifiedSeller: boolean;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const presets =
    typeof item.priceETB === "number" && item.priceETB >= 300
      ? [
          {
            label: "-15%",
            price: Math.max(50, Math.round((item.priceETB * 0.85) / 50) * 50),
          },
          {
            label: "-10%",
            price: Math.max(50, Math.round((item.priceETB * 0.9) / 50) * 50),
          },
          {
            label: "-5%",
            price: Math.max(50, Math.round((item.priceETB * 0.95) / 50) * 50),
          },
          {
            label: "Listed",
            price: item.priceETB,
          },
        ]
      : [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/offers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: item.channel,
          messageId: item.messageId,
          offeredPriceETB: Number(offeredPrice),
          buyerContact: buyerContact.trim(),
          buyerName: buyerName.trim() || null,
          note: note.trim() || null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        offerId?: string;
        telegramDeepLink?: string;
        notifiedSeller?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.offerId || !data.telegramDeepLink) {
        setError(data.error ?? "Could not send offer right now.");
        return;
      }
      haptic("medium");
      setSubmitted({
        offerId: data.offerId,
        telegramDeepLink: data.telegramDeepLink,
        notifiedSeller: data.notifiedSeller === true,
      });
    } catch {
      setError("Network error while sending your offer.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="make-offer-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-t-3xl border border-line bg-surface shadow-modal sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gold-soft text-gold">
              <Handshake className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="make-offer-title"
                className="font-display text-base font-semibold text-ink"
              >
                Make Offer · <span lang="am">ዋጋ ድርድር</span>
              </h2>
              <p className="text-[11px] text-ink-2" translate="no">
                @{item.channel}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close offer modal"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5">
          {submitted ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-lg font-semibold text-ink">
                  Offer sent to @{item.channel}!
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-2">
                  {submitted.notifiedSeller
                    ? "The merchant received an instant Telegram notification and can accept or counter right away."
                    : "Your offer is saved in the merchant's inbox. Tap below to message them directly on Telegram with your offer pre-filled!"}
                </p>
              </div>

              <div className="rounded-2xl border border-line bg-surface-2 p-3 text-xs tabular-nums">
                <span className="text-ink-2">Your offer: </span>
                <strong className="text-ink">
                  {Number(offeredPrice).toLocaleString("en-US")} ETB
                </strong>
              </div>

              <div className="flex flex-col gap-2">
                <a
                  href={submitted.telegramDeepLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    e.preventDefault();
                    trackEvent({
                      type: "telegram_click",
                      channel: item.channel,
                      messageId: item.messageId,
                    });
                    openExternal(submitted.telegramDeepLink);
                  }}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
                >
                  Open Telegram with pre-filled offer
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-11 w-full rounded-xl border border-line bg-surface-2 text-xs font-semibold text-ink hover:border-line-strong"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <div className="rounded-2xl border border-line bg-surface-2/60 p-3">
                <p className="line-clamp-1 text-xs font-semibold text-ink">
                  {item.title}
                </p>
                <p className="mt-0.5 text-xs text-ink-2 tabular-nums">
                  Listed price:{" "}
                  <strong className="text-ink">{formatETB(item.priceETB)}</strong>
                </p>
              </div>

              <div>
                <label
                  htmlFor="offer-price"
                  className="block text-xs font-semibold text-ink"
                >
                  Your offer (ETB) *
                </label>
                <input
                  id="offer-price"
                  type="number"
                  min={50}
                  required
                  value={offeredPrice}
                  onChange={(e) => setOfferedPrice(e.target.value)}
                  placeholder="Enter amount in ETB"
                  className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm font-semibold text-ink tabular-nums focus:border-accent focus:bg-surface"
                />
                {presets.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {presets.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setOfferedPrice(String(preset.price))}
                        className="min-h-9 rounded-lg border border-line bg-surface-2 px-2.5 text-[11px] font-semibold text-ink-2 tabular-nums transition-colors hover:border-accent hover:text-accent"
                      >
                        {preset.label} ({preset.price.toLocaleString("en-US")})
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="offer-contact"
                    className="block text-xs font-semibold text-ink"
                  >
                    Telegram @username or Phone *
                  </label>
                  <input
                    id="offer-contact"
                    type="text"
                    required
                    minLength={3}
                    maxLength={64}
                    value={buyerContact}
                    onChange={(e) => setBuyerContact(e.target.value)}
                    placeholder="@username or 09..."
                    className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface"
                  />
                </div>
                <div>
                  <label
                    htmlFor="offer-name"
                    className="block text-xs font-semibold text-ink"
                  >
                    Your name (optional)
                  </label>
                  <input
                    id="offer-name"
                    type="text"
                    maxLength={60}
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="e.g. Dawit"
                    className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="offer-note"
                  className="block text-xs font-semibold text-ink"
                >
                  Short message (optional)
                </label>
                <input
                  id="offer-note"
                  type="text"
                  maxLength={240}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Can pick up at Bole today with Telebirr"
                  className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface"
                />
              </div>

              {error && (
                <p role="alert" className="text-xs font-semibold text-danger">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Handshake className="h-4 w-4" aria-hidden="true" />
                )}
                Send offer to seller
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
