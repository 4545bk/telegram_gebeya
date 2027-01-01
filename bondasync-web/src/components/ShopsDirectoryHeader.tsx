"use client";

import Link from "next/link";
import { ArrowLeft, PlusCircle, Store } from "lucide-react";
import { useLanguage } from "./LanguageProvider";

interface ShopsDirectoryHeaderProps {
  shopCount: number;
}

export function ShopsDirectoryHeader({ shopCount }: ShopsDirectoryHeaderProps) {
  const { locale, t } = useLanguage();
  const isAm = locale === "am";

  return (
    <section className="border-b border-line bg-surface">
      <div className="mx-auto max-w-[1680px] px-4 py-5 sm:px-6 sm:py-7">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-ink-2 transition-colors hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {t("backToMarketplace")}
        </Link>

        <div className="mt-2 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
              <Store className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isAm
                  ? `${shopCount} ንቁ የኢትዮጵያ ሱቆች`
                  : `${shopCount} Live Ethiopian Storefronts`}
              </span>
            </div>
            <h1 className="mt-2.5 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              {isAm
                ? "የተረጋገጡ የኢትዮጵያ ቴሌግራም ሱቆች"
                : "Verified Ethiopian Telegram Shops"}
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-ink-2">
              {isAm
                ? "በአዲስ አበባ፣ ሀዋሳ፣ አዳማ፣ ሀረር፣ ባህር ዳር እና ድሬዳዋ ያሉ ታማኝ የቴሌግራም ሱቆችን በእቃ ብዛት እና በእምነት ነጥብ ያግኙ።"
                : "Discover trusted Telegram channels across Addis Ababa, Hawassa, Adama, Harar, Bahir Dar, and Dire Dawa — ranked by active inventory and trust score."}
            </p>
          </div>

          <Link
            href="/submit"
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-accent px-5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            <span>
              {isAm ? "የቴሌግራም ቻናልዎን ያስገቡ" : "Add Your Telegram Channel"}
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}
