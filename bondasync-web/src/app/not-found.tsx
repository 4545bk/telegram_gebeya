import Link from "next/link";
import { Flame, Home, Search } from "lucide-react";
import { HuluTeraLogo } from "@/components/HuluTeraLogo";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

const RECOVERY_LINKS = [
  { href: "/c/phones", label: "Phones" },
  { href: "/c/electronics", label: "Electronics" },
  { href: "/c/cars", label: "Cars" },
  { href: "/c/fashion", label: "Fashion" },
  { href: "/c/shoes", label: "Shoes" },
  { href: "/c/furniture", label: "Furniture" },
  { href: "/c/cosmetics", label: "Beauty" },
];

export default function NotFoundPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-ink">
      <SiteHeader compact />

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-4 py-14 text-center"
      >
        <HuluTeraLogo variant="badge" className="h-16 w-16 rounded-2xl shadow-card" />

        <p className="mt-5 text-xs font-bold uppercase tracking-widest text-ink-3">
          404 · Listing or page not found
        </p>
        <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          This item may have sold out or moved
        </h1>
        <p className="mt-2 max-w-md text-sm text-ink-2">
          Search across all verified Ethiopian Telegram shops to find similar items in stock right now.
        </p>

        <form action="/" method="get" className="mt-6 w-full max-w-md">
          <div className="flex h-12 items-center rounded-full border-2 border-brand bg-surface pl-4 pr-1 transition-shadow focus-within:ring-2 focus-within:ring-brand/20">
            <input
              name="q"
              aria-label="Search HuluTera"
              placeholder="Search phones, shoes, cars, furniture…"
              className="min-w-0 flex-1 border-0 bg-transparent text-base text-ink outline-none placeholder:text-ink-3 focus:outline-none focus-visible:outline-none sm:text-sm"
            />
            <button
              type="submit"
              aria-label="Search"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-brand px-4 text-xs font-semibold text-accent-ink hover:bg-accent-hover"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              <span>Search</span>
            </button>
          </div>
        </form>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {RECOVERY_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="inline-flex min-h-9 items-center rounded-full border border-line bg-surface-2 px-3.5 text-xs font-semibold text-ink transition-colors hover:border-line-strong hover:text-accent"
            >
              {item.label}
            </Link>
          ))}
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link href="/" className="btn-primary">
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Back to HuluTera</span>
          </Link>
          <Link href="/trending" className="btn-outline">
            <Flame className="h-4 w-4" aria-hidden="true" />
            <span>Today&apos;s Deals</span>
          </Link>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
