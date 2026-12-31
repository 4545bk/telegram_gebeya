"use client";

import Link from "next/link";
import { ETHIOPIAN_CITIES } from "@/lib/cities";
import { useLanguage } from "./LanguageProvider";

interface SiteFooterProps {
  note?: string;
}

export function SiteFooter({ note }: SiteFooterProps) {
  const { locale, t } = useLanguage();

  return (
    <footer className="mt-12 border-t border-line bg-surface pb-[var(--safe-bottom)]">
      <div className="mx-auto max-w-[1680px] px-4 py-6 text-xs text-ink-2 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line/70 pb-4">
          <span className="font-semibold text-ink">
            {locale === "am" ? "ከተሞች:" : "Shop by city:"}
          </span>
          {ETHIOPIAN_CITIES.map((city) => (
            <Link
              key={city.slug}
              href={`/city/${city.slug}`}
              className="transition-colors hover:text-accent hover:underline"
            >
              {locale === "am" ? city.am : city.name}
            </Link>
          ))}
        </div>

        <div className="mt-4 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5">
            <Link
              href="/"
              aria-label="HuluTera Home"
              className="mt-0.5 shrink-0 rounded-lg"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icon-192.png"
                alt=""
                width={28}
                height={28}
                aria-hidden="true"
                className="h-7 w-7 rounded-lg object-cover"
              />
            </Link>
            <p className="max-w-xl leading-relaxed">{note ?? t("footerNote")}</p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-4">
            <Link
              href="/submit"
              className="inline-flex min-h-11 shrink-0 items-center font-semibold text-accent transition-colors hover:underline sm:min-h-0"
            >
              {locale === "am" ? "ቻናል ያስገቡ" : "Add Channel"}
            </Link>
            <Link
              href="/merchant"
              className="inline-flex min-h-11 shrink-0 items-center font-semibold text-ink transition-colors hover:text-accent hover:underline sm:min-h-0"
            >
              Merchant Portal
            </Link>
            <Link
              href="/trending"
              className="inline-flex min-h-11 shrink-0 items-center font-semibold text-ink transition-colors hover:text-accent hover:underline sm:min-h-0"
            >
              Addis Daily Digest
            </Link>
            <Link
              href="/legal"
              className="inline-flex min-h-11 shrink-0 items-center font-semibold text-ink transition-colors hover:text-accent hover:underline sm:min-h-0"
            >
              {t("footerLegal")}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
