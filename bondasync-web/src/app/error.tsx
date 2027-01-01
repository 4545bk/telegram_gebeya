"use client";

import Link from "next/link";
import { Home, RotateCcw } from "lucide-react";
import { HuluTeraLogo } from "@/components/HuluTeraLogo";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalErrorPage({ reset }: GlobalErrorProps) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-4 py-12 text-center text-ink">
      <HuluTeraLogo variant="badge" className="h-16 w-16 rounded-2xl shadow-card" />
      <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-ink">
        Something took too long to load
      </h1>
      <p className="mt-2 max-w-md text-sm text-ink-2">
        Your connection or our live catalog sync hit a quick hiccup. Tap retry to reload cleanly.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button type="button" onClick={reset} className="btn-primary">
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Try again</span>
        </button>
        <Link href="/" className="btn-outline">
          <Home className="h-4 w-4" aria-hidden="true" />
          <span>Back to Home</span>
        </Link>
      </div>
    </div>
  );
}
