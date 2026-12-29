"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

export type PaginationToken = number | "ellipsis";

export function getPaginationWindow(
  currentPage: number,
  totalPages: number
): PaginationToken[] {
  if (totalPages <= 1) return [1];
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const tokens: PaginationToken[] = [1];

  if (currentPage <= 4) {
    tokens.push(2, 3, 4, 5, "ellipsis", totalPages);
    return tokens;
  }

  if (currentPage >= totalPages - 3) {
    tokens.push(
      "ellipsis",
      totalPages - 4,
      totalPages - 3,
      totalPages - 2,
      totalPages - 1,
      totalPages
    );
    return tokens;
  }

  tokens.push(
    "ellipsis",
    currentPage - 1,
    currentPage,
    currentPage + 1,
    "ellipsis",
    totalPages
  );
  return tokens;
}

interface PaginationBarProps {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  isLoading?: boolean;
  onPageChange: (nextPage: number) => void;
}

export function PaginationBar({
  page,
  totalPages,
  totalItems,
  pageSize,
  isLoading = false,
  onPageChange,
}: PaginationBarProps) {
  if (totalPages <= 1) return null;

  const tokens = getPaginationWindow(page, totalPages);
  const startItem = (page - 1) * pageSize + 1;
  const endItem = Math.min(page * pageSize, totalItems);

  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-line pt-5 sm:flex-row">
      <p className="text-xs text-ink-2 tabular-nums">
        Showing <strong className="font-semibold text-ink">{startItem}–{endItem}</strong>{" "}
        of <strong className="font-semibold text-ink">{totalItems}</strong> · Page{" "}
        <strong className="font-semibold text-ink">{page}</strong> of{" "}
        <strong className="font-semibold text-ink">{totalPages}</strong>
      </p>

      <nav
        aria-label="Pagination"
        className="flex flex-wrap items-center justify-center gap-1"
      >
        <button
          type="button"
          disabled={page <= 1 || isLoading}
          onClick={() => onPageChange(page - 1)}
          aria-label="Previous page"
          className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-line-strong hover:text-accent disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          <span>Prev</span>
        </button>

        {tokens.map((tok, idx) =>
          tok === "ellipsis" ? (
            <span
              key={`ellipsis-${idx}`}
              aria-hidden="true"
              className="inline-flex min-h-11 min-w-8 items-center justify-center text-xs text-ink-3"
            >
              …
            </span>
          ) : (
            <button
              key={tok}
              type="button"
              disabled={isLoading}
              aria-current={tok === page ? "page" : undefined}
              onClick={() => onPageChange(tok)}
              className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border px-2 text-xs font-semibold transition-colors tabular-nums ${
                tok === page
                  ? "border-accent bg-accent text-accent-ink"
                  : "border-line bg-surface text-ink hover:border-line-strong hover:text-accent"
              }`}
            >
              {tok}
            </button>
          )
        )}

        <button
          type="button"
          disabled={page >= totalPages || isLoading}
          onClick={() => onPageChange(page + 1)}
          aria-label="Next page"
          className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-line-strong hover:text-accent disabled:cursor-not-allowed disabled:opacity-45"
        >
          <span>Next</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </nav>
    </div>
  );
}
