"use client";

import Link from "next/link";
import { ArrowUpRight, Flame, Send, ShieldCheck, Store } from "lucide-react";
import { ETHIOPIAN_CITIES } from "@/lib/cities";
import { HuluTeraLogo } from "./HuluTeraLogo";
import { useLanguage } from "./LanguageProvider";

interface SiteFooterProps {
  note?: string;
}

const FOOTER_CATEGORIES = [
  { slug: "phones", en: "Phones", am: "ስልኮች" },
  { slug: "electronics", en: "Electronics & Laptops", am: "ኤሌክትሮኒክስ" },
  { slug: "cars", en: "Cars & Vehicles", am: "መኪኖች" },
  { slug: "fashion", en: "Fashion & Bonda", am: "ፋሽን እና ቦንዳ" },
  { slug: "shoes", en: "Shoes & Sneakers", am: "ጫማ" },
  { slug: "furniture", en: "Furniture", am: "ፈርኒቸር" },
  { slug: "cosmetics", en: "Beauty & Perfumes", am: "ውበት እና ሽቶ" },
  { slug: "home", en: "Home & Appliances", am: "የቤት እቃዎች" },
];

export function SiteFooter({ note }: SiteFooterProps) {
  const { locale, t } = useLanguage();
  const botUsername =
    process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME?.trim() || "HuluTeraBot";

  return (
    <footer className="mt-12 border-t border-line bg-surface pb-[var(--safe-bottom)] text-ink-2">
      <div className="mx-auto max-w-[1680px] px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        {/* 4-Column Marketplace Footer */}
        <div className="grid grid-cols-1 gap-8 border-b border-line pb-8 sm:grid-cols-2 lg:grid-cols-12">
          {/* Col 1: Brand Identity + Official Telegram Channels */}
          <div className="space-y-3 lg:col-span-4">
            <Link href="/" className="inline-flex items-center gap-2.5" translate="no">
              <HuluTeraLogo variant="badge" className="h-9 w-9 rounded-xl" />
              <span className="flex flex-col leading-none">
                <span className="font-display text-lg font-bold tracking-tight text-ink">
                  HuluTera
                </span>
                <span lang="am" className="text-[11px] font-medium text-ink-3">
                  ሁሉ ተራ · Ethiopia
                </span>
              </span>
            </Link>

            <p className="max-w-sm text-xs leading-relaxed text-ink-2">
              {note ?? t("footerNote")}
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href={`https://t.me/${botUsername}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-brand px-3.5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span translate="no">@{botUsername}</span>
              </a>
              <a
                href="https://t.me/HuluTeraDeals"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3.5 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
              >
                <Flame className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                <span translate="no">@HuluTeraDeals</span>
              </a>
            </div>
          </div>

          {/* Col 2: Top Categories */}
          <div className="lg:col-span-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-ink">
              {locale === "am" ? "ምድቦች" : "Top Categories"}
            </h2>
            <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs sm:grid-cols-1">
              {FOOTER_CATEGORIES.map((cat) => (
                <li key={cat.slug}>
                  <Link
                    href={`/c/${cat.slug}`}
                    className="transition-colors hover:text-accent hover:underline"
                  >
                    {locale === "am" ? cat.am : cat.en}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Col 3: Ethiopian Cities */}
          <div className="lg:col-span-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-ink">
              {locale === "am" ? "በከተማ ይገበዩ" : "Shop by City"}
            </h2>
            <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
              {ETHIOPIAN_CITIES.map((city) => (
                <li key={city.slug}>
                  <Link
                    href={`/city/${city.slug}`}
                    className="transition-colors hover:text-accent hover:underline"
                  >
                    {locale === "am" ? city.am : city.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Col 4: For Merchants, Discovery & Legal */}
          <div className="lg:col-span-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-ink">
              {locale === "am" ? "ለነጋዴዎች እና እገዛ" : "Merchants & Help"}
            </h2>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <Link
                  href="/submit"
                  className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                >
                  <span>{locale === "am" ? "+ ቻናል ያስገቡ" : "+ Add Your Channel"}</span>
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </li>
              <li>
                <Link
                  href="/merchant"
                  className="inline-flex items-center gap-1 font-medium text-ink transition-colors hover:text-accent hover:underline"
                >
                  <Store className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                  <span>{locale === "am" ? "የነጋዴ ፖርታል" : "Merchant Portal"}</span>
                </Link>
              </li>
              <li>
                <Link
                  href="/shops"
                  className="transition-colors hover:text-accent hover:underline"
                >
                  {locale === "am" ? "የተረጋገጡ ሱቆች" : "Verified Shops"}
                </Link>
              </li>
              <li>
                <Link
                  href="/trending"
                  className="transition-colors hover:text-accent hover:underline"
                >
                  {locale === "am" ? "የዛሬ ቅናሾች" : "Addis Daily Digest"}
                </Link>
              </li>
              <li>
                <Link
                  href="/map"
                  className="transition-colors hover:text-accent hover:underline"
                >
                  {locale === "am" ? "የኢትዮጵያ ካርታ" : "Ethiopia Map View"}
                </Link>
              </li>
              <li>
                <Link
                  href="/?sector=job#catalog-section"
                  className="transition-colors hover:text-accent hover:underline"
                >
                  {locale === "am" ? "ስራዎች እና እድሎች" : "Jobs & Opportunities"}
                </Link>
              </li>
              <li>
                <Link
                  href="/legal"
                  className="inline-flex items-center gap-1 transition-colors hover:text-accent hover:underline"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                  <span>{t("footerLegal")}</span>
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright & Trust Bar */}
        <div className="mt-5 flex flex-col items-start justify-between gap-2 text-[11px] text-ink-3 sm:flex-row sm:items-center">
          <p>
            © {new Date().getFullYear()} HuluTera (ሁሉ ተራ) ·{" "}
            {locale === "am"
              ? "የኢትዮጵያ የቴሌግራም ገበያ ፍለጋ — ዜሮ ኮሚሽን።"
              : "Ethiopia's live Telegram marketplace — direct buyer-to-seller deals with zero commission."}
          </p>
          <p className="tabular-nums">
            {locale === "am" ? "አዲስ አበባ · መላው ኢትዮጵያ" : "Addis Ababa · All Ethiopia"}
          </p>
        </div>
      </div>
    </footer>
  );
}
