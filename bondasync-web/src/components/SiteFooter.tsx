import Link from "next/link";

interface SiteFooterProps {
  note?: string;
}

export function SiteFooter({
  note = "Telegram Gebeya indexes public Ethiopian business Telegram channels only. Sellers can claim or remove their storefront anytime.",
}: SiteFooterProps) {
  return (
    <footer className="mt-12 border-t border-line bg-surface pb-[var(--safe-bottom)]">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-3 px-4 py-6 text-xs text-ink-2 sm:flex-row sm:items-center sm:px-6">
        <p className="max-w-xl leading-relaxed">{note}</p>
        <Link
          href="/legal"
          className="inline-flex min-h-11 shrink-0 items-center font-semibold text-ink transition-colors hover:text-accent hover:underline sm:min-h-0"
        >
          Privacy &amp; removal policy
        </Link>
      </div>
    </footer>
  );
}
