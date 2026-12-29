"use client";

import Link from "next/link";
import { useLanguage } from "./LanguageProvider";

interface SiteFooterProps {
  note?: string;
}

export function SiteFooter({ note }: SiteFooterProps) {
  const { t } = useLanguage();

  return (
    <footer className="mt-12 border-t border-line bg-surface pb-[var(--safe-bottom)]">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-3 px-4 py-6 text-xs text-ink-2 sm:flex-row sm:items-center sm:px-6">
        <p className="max-w-xl leading-relaxed">{note ?? t("footerNote")}</p>
        <div className="flex shrink-0 flex-wrap items-center gap-4">
          <Link
            href="/merchant"
            className="inline-flex min-h-11 shrink-0 items-center font-semibold text-ink transition-colors hover:text-accent hover:underline sm:min-h-0"
          >
            Merchant Portal
          </Link>
          <Link
            href="/trending"
            className="inline-flex min-h-11 shrink-0 items-center font-semibold text-accent transition-colors hover:underline sm:min-h-0"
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
    </footer>
  );
}
