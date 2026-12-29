"use client";

import Link from "next/link";
import { RotateCcw } from "lucide-react";

interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-12 text-ink">
      <div
        role="alert"
        className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 text-center shadow-card sm:p-8"
      >
        <p className="text-xs font-semibold text-danger">Something went wrong</p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-ink">
          Unable to load listings
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-2">
          A temporary error interrupted loading. Try again, or return to the main
          search page.
        </p>
        {error.digest && (
          <p className="mt-2 font-mono text-xs text-ink-3">Ref: {error.digest}</p>
        )}
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line bg-surface-2 px-5 text-sm font-semibold text-ink transition-colors hover:border-line-strong"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}
