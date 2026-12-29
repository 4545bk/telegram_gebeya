import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-12 text-ink">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 text-center shadow-card sm:p-8">
        <p className="text-xs font-semibold text-accent">404</p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-ink">
          This storefront isn&apos;t available
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-2">
          The shop may have been removed by its owner, or the link handle is
          incorrect.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Telegram Gebeya
        </Link>
      </div>
    </div>
  );
}
