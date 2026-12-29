import Link from "next/link";
import { Database, Radio, Sparkles } from "lucide-react";

interface SiteHeaderProps {
  shopCount: number;
  availableCount: number;
  aiCount: number;
  dataSource: "mongodb" | "json";
}

export function SiteHeader({
  shopCount,
  availableCount,
  aiCount,
  dataSource,
}: SiteHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/85 pt-[var(--safe-top)] backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
        <Link
          href="/"
          className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-xl pr-2"
          translate="no"
        >
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent font-display text-sm font-bold tracking-tight text-accent-ink"
          >
            TG
          </span>
          <span className="truncate font-display text-lg font-semibold tracking-tight text-ink sm:text-xl">
            Telegram Gebeya
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-2 text-xs font-medium">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-ink-2 tabular-nums">
            <Radio className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            <span>
              <strong className="font-semibold text-ink">{shopCount}</strong> shops
              <span className="hidden sm:inline">
                {" "}
                ·{" "}
                <strong className="font-semibold text-ink">
                  {availableCount}
                </strong>{" "}
                available
              </span>
            </span>
          </span>

          <span className="hidden items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-ink-2 md:inline-flex">
            {aiCount > 0 ? (
              <>
                <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                <span className="tabular-nums">AI ({aiCount})</span>
              </>
            ) : (
              <>
                <Database className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                <span>{dataSource === "mongodb" ? "Live DB" : "Local"}</span>
              </>
            )}
          </span>
        </div>
      </div>
    </header>
  );
}
