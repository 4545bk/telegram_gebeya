"use client";

import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";

interface RetryButtonProps {
  label?: string;
}

export function RetryButton({ label = "Retry connection" }: RetryButtonProps) {
  const router = useRouter();

  return (
    <button
      type="button"
      onClick={() => router.refresh()}
      className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
    >
      <RotateCcw className="h-4 w-4" aria-hidden="true" />
      {label}
    </button>
  );
}
