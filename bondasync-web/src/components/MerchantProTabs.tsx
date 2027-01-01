"use client";

import Link from "next/link";
import { useState } from "react";
import {
  BarChart3,
  Camera,
  Check,
  CheckCircle2,
  ExternalLink,
  Handshake,
  Loader2,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import {
  BOOST_PLANS,
  buildBuyerContactLink,
  type BoostPlanId,
} from "@/lib/offers";
import { formatETB, formatPostDate } from "./categories";

export interface MerchantOfferRow {
  offerId: string;
  messageId: number;
  productTitle: string;
  listedPriceETB: number | null;
  offeredPriceETB: number;
  buyerName: string | null;
  buyerContact: string;
  note: string | null;
  status: string;
  counterPriceETB: number | null;
  merchantNote: string | null;
  createdAt: string | null;
}

export interface MerchantBoostRow {
  boostId: string;
  plan: string;
  planLabel: string;
  amountETB: number;
  durationDays: number;
  paymentMethod: string;
  receiptRef: string;
  note: string | null;
  status: string;
  createdAt: string | null;
}

export interface MerchantDailyPoint {
  date: string;
  shopViews: number;
  productViews: number;
  telegramClicks: number;
}

export interface MerchantTopProductRow {
  messageId: number;
  title: string;
  priceETB: number | null;
  image: string | null;
  productViews: number;
  telegramClicks: number;
}

const OFFER_BADGE_MAP: Record<string, { label: string; cls: string }> = {
  pending: { label: "New Offer", cls: "bg-gold-soft text-gold" },
  accepted: { label: "Accepted", cls: "bg-accent-soft text-accent" },
  countered: { label: "Countered", cls: "bg-surface-2 text-ink" },
  closed_sold: { label: "Closed · SOLD", cls: "bg-accent text-accent-ink" },
  declined: { label: "Declined", cls: "bg-danger-soft text-danger" },
};

export function MerchantInboxTab({
  channel,
  offers,
  onUpdated,
}: {
  channel: string;
  offers: MerchantOfferRow[];
  onUpdated: () => Promise<void>;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [counterOfferId, setCounterOfferId] = useState<string | null>(null);
  const [counterPrice, setCounterPrice] = useState("");
  const [counterNote, setCounterNote] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const updateOffer = async (
    offerId: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    setBusyId(offerId);
    setToast(null);
    try {
      const res = await fetch(`/api/merchant/offers/${encodeURIComponent(offerId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setToast(data.error ?? "Failed to update offer.");
        return;
      }
      setCounterOfferId(null);
      setToast(successMsg);
      await onUpdated();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="mt-6 rounded-3xl border border-line bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="inline-flex items-center gap-2 font-display text-lg font-semibold text-ink">
            <Handshake className="h-4 w-4 text-gold" aria-hidden="true" />
            Buyer Offers &amp; Negotiation Inbox ({offers.length})
          </h2>
          <p className="mt-0.5 text-xs text-ink-2">
            Respond fast to buyer offers. Marking a deal{" "}
            <strong className="text-ink">Closed &amp; SOLD</strong> automatically marks
            the item sold on your storefront.
          </p>
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent-soft/60 px-3.5 py-2.5 text-xs font-medium text-accent"
        >
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss message"
            className="text-ink-2 hover:text-ink"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {offers.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-line-strong bg-surface-2/40 p-8 text-center">
          <p className="text-sm font-semibold text-ink">No buyer offers yet</p>
          <p className="mt-1 text-xs text-ink-2">
            When shoppers click <strong>Make Offer / ዋጋ ድርድር</strong> on your listings,
            their offers and Telegram contacts appear here instantly.
          </p>
        </div>
      ) : (
        <ul className="mt-5 divide-y divide-line">
          {offers.map((offer) => {
            const badge = OFFER_BADGE_MAP[offer.status] ?? {
              label: offer.status,
              cls: "bg-surface-2 text-ink-2",
            };
            const contactHref = buildBuyerContactLink(offer.buyerContact);
            const isBusy = busyId === offer.offerId;
            const isCountering = counterOfferId === offer.offerId;

            return (
              <li key={offer.offerId} className="py-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                      <Link
                        href={`/p/${encodeURIComponent(channel)}/${offer.messageId}`}
                        className="truncate text-sm font-semibold text-ink hover:text-accent hover:underline"
                      >
                        {offer.productTitle}
                      </Link>
                    </div>

                    <p className="text-xs text-ink-2 tabular-nums">
                      Offered:{" "}
                      <strong className="text-sm text-ink">
                        {formatETB(offer.offeredPriceETB)}
                      </strong>
                      {offer.listedPriceETB !== null && (
                        <> (Listed {formatETB(offer.listedPriceETB)})</>
                      )}
                      {offer.counterPriceETB !== null && (
                        <>
                          {" "}
                          · Counter:{" "}
                          <strong className="text-accent">
                            {formatETB(offer.counterPriceETB)}
                          </strong>
                        </>
                      )}
                    </p>

                    <p className="text-xs text-ink-2">
                      Buyer:{" "}
                      <strong className="text-ink">
                        {offer.buyerName ? `${offer.buyerName} · ` : ""}
                        {offer.buyerContact}
                      </strong>
                      {offer.createdAt ? ` · ${formatPostDate(offer.createdAt)}` : ""}
                    </p>

                    {offer.note && (
                      <p className="rounded-xl border border-line bg-surface-2/60 px-3 py-2 text-xs text-ink-2">
                        “{offer.note}”
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {contactHref && (
                      <a
                        href={contactHref}
                        target={contactHref.startsWith("http") ? "_blank" : undefined}
                        rel={
                          contactHref.startsWith("http")
                            ? "noopener noreferrer"
                            : undefined
                        }
                        className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-line bg-surface-2 px-3 text-xs font-semibold text-ink hover:border-line-strong"
                      >
                        Contact buyer
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    )}

                    {offer.status !== "closed_sold" && (
                      <>
                        {offer.status !== "accepted" && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void updateOffer(
                                offer.offerId,
                                { status: "accepted" },
                                "Offer accepted! Reach out to the buyer to complete delivery."
                              )
                            }
                            className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-accent-soft px-3 text-xs font-semibold text-accent hover:bg-accent hover:text-accent-ink disabled:opacity-60"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Accept
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            if (isCountering) {
                              setCounterOfferId(null);
                            } else {
                              setCounterOfferId(offer.offerId);
                              setCounterPrice(
                                String(
                                  offer.listedPriceETB ?? offer.offeredPriceETB
                                )
                              );
                              setCounterNote(offer.merchantNote ?? "");
                            }
                          }}
                          className="inline-flex min-h-11 items-center rounded-xl border border-line bg-surface-2 px-3 text-xs font-semibold text-ink hover:border-line-strong disabled:opacity-60"
                        >
                          Counter
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void updateOffer(
                              offer.offerId,
                              { status: "closed_sold" },
                              "Deal closed and listing automatically marked SOLD!"
                            )
                          }
                          className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-accent px-3 text-xs font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Close &amp; SOLD
                        </button>

                        {offer.status !== "declined" && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void updateOffer(
                                offer.offerId,
                                { status: "declined" },
                                "Offer declined."
                              )
                            }
                            className="inline-flex min-h-11 items-center rounded-xl border border-danger/30 bg-danger-soft px-3 text-xs font-semibold text-danger disabled:opacity-60"
                          >
                            Decline
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {isCountering && (
                  <div className="mt-3 flex flex-wrap items-end gap-2 rounded-2xl border border-line bg-surface-2/60 p-3.5">
                    <div>
                      <label
                        htmlFor={`counter-price-${offer.offerId}`}
                        className="block text-[11px] font-semibold text-ink-2"
                      >
                        Counter price (ETB)
                      </label>
                      <input
                        id={`counter-price-${offer.offerId}`}
                        type="number"
                        min={50}
                        value={counterPrice}
                        onChange={(e) => setCounterPrice(e.target.value)}
                        className="mt-1 min-h-11 w-36 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink tabular-nums"
                      />
                    </div>
                    <div className="min-w-44 flex-1">
                      <label
                        htmlFor={`counter-note-${offer.offerId}`}
                        className="block text-[11px] font-semibold text-ink-2"
                      >
                        Seller note (optional)
                      </label>
                      <input
                        id={`counter-note-${offer.offerId}`}
                        type="text"
                        value={counterNote}
                        onChange={(e) => setCounterNote(e.target.value)}
                        placeholder="Final price with free delivery"
                        className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-xs text-ink"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void updateOffer(
                          offer.offerId,
                          {
                            status: "countered",
                            counterPriceETB: Number(counterPrice),
                            merchantNote: counterNote.trim() || null,
                          },
                          "Counter-offer recorded."
                        )
                      }
                      className="min-h-11 rounded-xl bg-accent px-4 text-xs font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-60"
                    >
                      Save counter
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function MerchantAnalyticsTab({
  channel,
  last30Days,
  dailySeries,
  topProducts,
  totalOffers,
  closedOffers,
}: {
  channel: string;
  last30Days: {
    shopViews: number;
    productViews: number;
    telegramClicks: number;
    ctrPercent: number;
  };
  dailySeries: MerchantDailyPoint[];
  topProducts: MerchantTopProductRow[];
  totalOffers: number;
  closedOffers: number;
}) {
  const maxDayTotal = Math.max(
    1,
    ...dailySeries.map((d) => d.shopViews + d.productViews + d.telegramClicks)
  );

  const funnelSteps = [
    {
      label: "30d Storefront Views",
      value: last30Days.shopViews,
      sub: "Shoppers visiting /s/" + channel,
    },
    {
      label: "30d Product Opens",
      value: last30Days.productViews,
      sub: "Detailed photo & price inspections",
    },
    {
      label: "Offers Received",
      value: totalOffers,
      sub: `${closedOffers} closed as SOLD`,
    },
    {
      label: "30d Telegram Clicks",
      value: last30Days.telegramClicks,
      sub: `${last30Days.ctrPercent}% overall conversion`,
    },
  ];

  return (
    <div className="mt-6 space-y-6">
      {/* Conversion Funnel */}
      <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6">
        <h2 className="inline-flex items-center gap-2 font-display text-lg font-semibold text-ink">
          <TrendingUp className="h-4 w-4 text-accent" aria-hidden="true" />
          30-Day Conversion Funnel
        </h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {funnelSteps.map((step) => (
            <div
              key={step.label}
              className="rounded-2xl border border-line bg-surface-2/60 p-4"
            >
              <p className="text-xs text-ink-2">{step.label}</p>
              <p className="mt-1 font-display text-2xl font-bold text-ink tabular-nums">
                {step.value.toLocaleString("en-US")}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-3">{step.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 14-Day Activity Chart */}
      <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-2 font-display text-lg font-semibold text-ink">
            <BarChart3 className="h-4 w-4 text-accent" aria-hidden="true" />
            14-Day Storefront Activity (Addis Time)
          </h2>
          <div className="flex items-center gap-3 text-[11px] text-ink-2">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-accent/35" aria-hidden="true" />
              Views
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-accent" aria-hidden="true" />
              Telegram Clicks
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-14 items-end gap-1.5 sm:gap-2">
          {dailySeries.map((day) => {
            const views = day.shopViews + day.productViews;
            const total = views + day.telegramClicks;
            const totalPct = Math.max(4, Math.round((total / maxDayTotal) * 100));
            const clickPct =
              total > 0 ? Math.round((day.telegramClicks / total) * 100) : 0;

            return (
              <div key={day.date} className="flex flex-col items-center gap-1.5">
                <div
                  title={`${day.date}: ${views} views · ${day.telegramClicks} Telegram clicks`}
                  className="flex h-32 w-full items-end rounded-lg bg-surface-2 p-0.5"
                >
                  <div
                    style={{ height: `${totalPct}%` }}
                    className="flex w-full flex-col justify-end overflow-hidden rounded-md bg-accent/30"
                  >
                    {clickPct > 0 && (
                      <div
                        style={{ height: `${clickPct}%` }}
                        className="w-full bg-accent"
                      />
                    )}
                  </div>
                </div>
                <span className="text-[10px] text-ink-3 tabular-nums">
                  {day.date.slice(8)}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Top Performing Products */}
      <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6">
        <h2 className="font-display text-lg font-semibold text-ink">
          Top Performing Listings
        </h2>
        {topProducts.length === 0 ? (
          <p className="mt-3 text-xs text-ink-2">
            Share your storefront link to start tracking your highest-converting items.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {topProducts.map((prod) => (
              <li
                key={prod.messageId}
                className="flex items-center justify-between gap-3 py-3 text-xs"
              >
                <div className="min-w-0">
                  <Link
                    href={`/p/${encodeURIComponent(channel)}/${prod.messageId}`}
                    className="block truncate font-semibold text-ink hover:text-accent hover:underline"
                  >
                    {prod.title}
                  </Link>
                  <p className="text-ink-2 tabular-nums">
                    {formatETB(prod.priceETB)}
                  </p>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <p className="font-semibold text-accent">
                    {prod.telegramClicks} clicks
                  </p>
                  <p className="text-ink-3">{prod.productViews} views</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function MerchantBoostTab({
  featured,
  featuredUntil,
  boostRequests,
  onSubmitted,
}: {
  featured: boolean;
  featuredUntil: string | null;
  boostRequests: MerchantBoostRow[];
  onSubmitted: () => Promise<void>;
}) {
  const [plan, setPlan] = useState<BoostPlanId>("featured_7d");
  const [paymentMethod, setPaymentMethod] = useState<"telebirr" | "chapa" | "cbe_bank">(
    "telebirr"
  );
  const [receiptRef, setReceiptRef] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanNote, setScanNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleReceiptImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 3_200_000) {
      setError("Receipt screenshot must be smaller than 3 MB.");
      return;
    }

    setScanning(true);
    setError(null);
    setScanNote(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("Failed to read file"));
        reader.readAsDataURL(file);
      });

      const res = await fetch("/api/merchant/receipt-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType: file.type || "image/jpeg",
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        isReceipt?: boolean;
        transactionCode?: string | null;
        amountETB?: number | null;
        bankName?: string;
        reasonIfInvalid?: string | null;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        setError(data.error ?? "Could not scan screenshot. Please type the reference code manually.");
        return;
      }

      if (!data.isReceipt) {
        setError(
          data.reasonIfInvalid ??
            "That image does not look like a Telebirr or Ethiopian bank receipt."
        );
        return;
      }

      if (data.transactionCode) {
        setReceiptRef(data.transactionCode);
      }
      if (data.bankName) {
        const lower = data.bankName.toLowerCase();
        if (lower.includes("telebirr")) setPaymentMethod("telebirr");
        else if (lower.includes("cbe") || lower.includes("bank") || lower.includes("awash")) {
          setPaymentMethod("cbe_bank");
        }
      }

      const detectedSummary = [
        data.bankName ? `${data.bankName}` : null,
        data.transactionCode ? `Ref ${data.transactionCode}` : null,
        data.amountETB ? `${data.amountETB.toLocaleString("en-US")} ETB` : null,
      ]
        .filter(Boolean)
        .join(" · ");
      setScanNote(
        detectedSummary
          ? `Auto-filled from receipt: ${detectedSummary}`
          : "Receipt scanned — please confirm your transaction reference below."
      );
    } catch {
      setError("Could not read screenshot. Please type the transaction reference manually.");
    } finally {
      setScanning(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/merchant/boosts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan,
          paymentMethod,
          receiptRef,
          note: note.trim() || null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
        autoApproved?: boolean;
      };
      if (!res.ok) {
        setError(data.error ?? "Could not submit boost request.");
        return;
      }
      setReceiptRef("");
      setNote("");
      setScanNote(null);
      setSuccess(
        data.message ??
          "Boost request submitted! Our Addis ops team verifies receipts quickly and activates your Featured badge."
      );
      await onSubmitted();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
      <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="inline-flex items-center gap-2 font-display text-lg font-semibold text-ink">
              <Sparkles className="h-4 w-4 text-gold" aria-hidden="true" />
              Promote Your Storefront
            </h2>
            <p className="mt-1 text-xs text-ink-2">
              Appear at the top of the HuluTera homepage storefront rail &amp;
              boost discovery across Addis Ababa.
            </p>
          </div>
          {featured && (
            <span className="rounded-full bg-gold-soft px-3 py-1 text-xs font-semibold text-gold">
              Currently Featured
              {featuredUntil ? ` · until ${formatPostDate(featuredUntil)}` : ""}
            </span>
          )}
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {(Object.keys(BOOST_PLANS) as BoostPlanId[]).map((id) => {
              const p = BOOST_PLANS[id];
              const selected = plan === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setPlan(id)}
                  className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition-colors ${
                    selected
                      ? "border-accent bg-accent-soft/60"
                      : "border-line bg-surface-2/50 hover:border-line-strong"
                  }`}
                >
                  <span className="text-xs font-semibold text-ink">{p.label}</span>
                  <span className="mt-1 font-display text-lg font-bold text-accent tabular-nums">
                    {p.amountETB.toLocaleString("en-US")} ETB
                  </span>
                  <span className="mt-0.5 text-[11px] text-ink-2" lang="am">
                    {p.amLabel}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-dashed border-line-strong bg-surface-2/40 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink">
                  Instant Telebirr / CBE Receipt Scanner (Optional)
                </p>
                <p className="text-[11px] text-ink-2">
                  Upload your payment screenshot to auto-fill the transaction code &amp; verify Telebirr receipts directly with Ethio Telecom.
                </p>
              </div>
              <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-accent">
                {scanning ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" aria-hidden="true" />
                ) : (
                  <Camera className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                )}
                {scanning ? "Scanning..." : "Scan Receipt"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={scanning}
                  onChange={(e) => void handleReceiptImageUpload(e)}
                  className="sr-only"
                />
              </label>
            </div>
            {scanNote && (
              <p role="status" className="mt-2 text-[11px] font-semibold text-accent">
                {scanNote}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="boost-method"
                className="block text-xs font-semibold text-ink"
              >
                Payment method
              </label>
              <select
                id="boost-method"
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(
                    e.target.value as "telebirr" | "chapa" | "cbe_bank"
                  )
                }
                className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3 text-sm text-ink focus:border-accent"
              >
                <option value="telebirr">Telebirr</option>
                <option value="chapa">Chapa</option>
                <option value="cbe_bank">CBE / Bank Transfer</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="boost-ref"
                className="block text-xs font-semibold text-ink"
              >
                Payment receipt / transaction reference *
              </label>
              <input
                id="boost-ref"
                type="text"
                required
                minLength={4}
                maxLength={80}
                value={receiptRef}
                onChange={(e) => setReceiptRef(e.target.value)}
                placeholder="e.g. TXN-984312 or FT26..."
                className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface"
              />
            </div>
          </div>

          <div>
            <label htmlFor="boost-note" className="block text-xs font-semibold text-ink">
              Campaign note (optional)
            </label>
            <input
              id="boost-note"
              type="text"
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Holiday sale campaign for Sneakers"
              className="mt-1 min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-sm text-ink placeholder:text-ink-3 focus:border-accent focus:bg-surface"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-semibold text-danger">
              {error}
            </p>
          )}
          {success && (
            <p role="status" className="text-xs font-semibold text-accent">
              {success}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-accent px-6 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            )}
            Submit boost request ({BOOST_PLANS[plan].amountETB.toLocaleString("en-US")} ETB)
          </button>
        </form>
      </section>

      <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6 lg:col-span-5">
        <h3 className="font-display text-base font-semibold text-ink">
          Boost History ({boostRequests.length})
        </h3>
        {boostRequests.length === 0 ? (
          <p className="mt-3 text-xs text-ink-2">
            No boost requests submitted yet. Once approved, your shop gets a Featured
            Storefront badge automatically.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {boostRequests.map((req) => (
              <li key={req.boostId} className="py-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-ink">{req.planLabel}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      req.status === "approved"
                        ? "bg-accent-soft text-accent"
                        : req.status === "rejected"
                          ? "bg-danger-soft text-danger"
                          : "bg-gold-soft text-gold"
                    }`}
                  >
                    {req.status}
                  </span>
                </div>
                <p className="mt-1 text-ink-2 tabular-nums">
                  {req.amountETB.toLocaleString("en-US")} ETB · {req.paymentMethod} · Ref{" "}
                  <strong className="text-ink">{req.receiptRef}</strong>
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
