"use client";

import Link from "next/link";
import { useState } from "react";
import { ShieldCheck, Sparkles, X } from "lucide-react";

interface ShopOwnerClaimStripProps {
  channel: string;
  views7d: number;
  clicks7d: number;
}

export function ShopOwnerClaimStrip({
  channel,
  views7d,
  clicks7d,
}: ShopOwnerClaimStripProps) {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  const hasActivity = views7d > 0 || clicks7d > 0;

  return (
    <div className="border-t border-line bg-accent-soft/80">
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs sm:px-6 lg:px-8">
        <div className="flex min-w-0 flex-1 items-center gap-2 text-ink">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-accent-ink">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <p className="min-w-0 leading-snug">
            <strong className="font-semibold text-ink">
              Own @{channel}?
            </strong>{" "}
            <span className="text-ink-2">
              {hasActivity ? (
                <>
                  Buyers viewed your items{" "}
                  <strong className="font-semibold tabular-nums text-ink">
                    {views7d.toLocaleString("en-US")} times
                  </strong>
                  {clicks7d > 0 && (
                    <>
                      {" "}
                      with{" "}
                      <strong className="font-semibold tabular-nums text-ink">
                        {clicks7d.toLocaleString("en-US")} Telegram clicks
                      </strong>
                    </>
                  )}{" "}
                  this week. Claim free to edit prices, mark sold &amp; unlock the
                  Verified Merchant badge.
                </>
              ) : (
                <>
                  Claim your free Ethiopian web storefront in 30 seconds to edit
                  ETB prices, track buyer views, and get &lt;2s instant bot sync.
                </>
              )}
            </span>
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Link
            href="/merchant"
            className="ios-press inline-flex min-h-9 items-center gap-1.5 rounded-full bg-brand px-3.5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Claim @{channel} Free</span>
          </Link>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Dismiss shop owner banner"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-surface hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
