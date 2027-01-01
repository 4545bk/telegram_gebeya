"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  Compass,
  ExternalLink,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldAlert,
  Sparkles,
  Store,
  Wallet,
  X,
} from "lucide-react";
import { HuluTeraLogo } from "../HuluTeraLogo";

interface NavItem {
  href: string;
  label: string;
  sub: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
  aliases?: string[];
}

const CORE_OPS_ITEMS: NavItem[] = [
  {
    href: "/admin",
    label: "Overview",
    sub: "Executive pulse",
    icon: LayoutDashboard,
    exact: true,
  },
  {
    href: "/admin/shops",
    label: "Shops & Channels",
    sub: "Directory & tiers",
    icon: Store,
  },
  {
    href: "/admin/discovery",
    label: "Discovery Queue",
    sub: "Approve & blocklist",
    icon: Compass,
  },
  {
    href: "/admin/listings",
    label: "Catalog & Safety",
    sub: "Scam & bait queue",
    icon: ShieldAlert,
  },
  {
    href: "/admin/sync",
    label: "Pipeline & Gaps",
    sub: "15m sync & heatmap",
    icon: Activity,
  },
];

const GROWTH_ITEMS: NavItem[] = [
  {
    href: "/admin/analytics",
    label: "Analytics & Demand",
    sub: "Searches & geo",
    icon: BarChart3,
  },
  {
    href: "/admin/growth",
    label: "Growth & Viral Studio",
    sub: "Push, deals & posters",
    icon: Sparkles,
    aliases: ["/admin/push"],
  },
  {
    href: "/admin/seo",
    label: "Technical SEO",
    sub: "IndexNow & schema",
    icon: Globe,
  },
  {
    href: "/admin/revenue",
    label: "Revenue & Audit",
    sub: "Boosts & admin logs",
    icon: Wallet,
  },
];

export function AdminSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // Close drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Close drawer on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  const isItemActive = (item: NavItem) => {
    if (item.exact) return pathname === item.href;
    if (pathname === item.href || pathname.startsWith(`${item.href}/`)) {
      return true;
    }
    return Boolean(
      item.aliases?.some(
        (alias) => pathname === alias || pathname.startsWith(`${alias}/`)
      )
    );
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await fetch("/api/admin/auth", { method: "DELETE" });
      router.push("/admin");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  const renderGroup = (title: string, items: NavItem[]) => (
    <div>
      <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-wider text-accent-ink/45">
        {title}
      </p>
      <ul className="space-y-1">
        {items.map((item) => {
          const Icon = item.icon;
          const active = isItemActive(item);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={() => setMobileOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs transition-colors ${
                  active
                    ? "bg-surface text-ink font-semibold shadow-xs"
                    : "text-accent-ink/75 hover:bg-accent-ink/10 hover:text-accent-ink"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active
                      ? "text-accent"
                      : "text-accent-ink/60 group-hover:text-accent-ink"
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate leading-tight">{item.label}</p>
                  <p
                    className={`truncate text-[10px] ${
                      active ? "text-ink-3" : "text-accent-ink/45"
                    }`}
                  >
                    {item.sub}
                  </p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );

  const sidebarInner = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="mb-6 flex items-center justify-between gap-2 px-1">
          <Link
            href="/admin"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2.5"
          >
            <HuluTeraLogo variant="on-dark" className="h-9 w-9 shrink-0" />
            <div className="min-w-0">
              <p className="truncate font-display text-base font-bold tracking-tight text-accent-ink">
                HuluTera Ops
              </p>
              <p className="truncate text-[10px] font-medium text-accent-ink/55">
                Command Center · ET
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close admin sidebar"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-accent-ink/70 hover:bg-accent-ink/10 hover:text-accent-ink lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Admin command navigation" className="space-y-6">
          {renderGroup("Core Operations", CORE_OPS_ITEMS)}
          {renderGroup("Growth & Revenue", GROWTH_ITEMS)}
        </nav>
      </div>

      <div className="mt-6 space-y-2 border-t border-accent-ink/12 pt-4">
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="flex min-h-10 items-center justify-between rounded-xl border border-accent-ink/15 bg-accent-ink/5 px-3 text-xs font-semibold text-accent-ink/85 transition-colors hover:bg-accent-ink/12 hover:text-accent-ink"
        >
          <span>View Live Marketplace</span>
          <ExternalLink className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
        </Link>

        <button
          type="button"
          onClick={() => void handleSignOut()}
          disabled={signingOut}
          className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-accent-ink/15 px-3 text-xs font-semibold text-accent-ink/75 transition-colors hover:border-danger/50 hover:bg-danger/15 hover:text-accent-ink disabled:opacity-50"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{signingOut ? "Signing out…" : "Sign Out"}</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Top Bar (< lg) */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-accent-ink/12 bg-brand px-4 py-2.5 text-accent-ink lg:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open admin navigation"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent-ink/15 bg-accent-ink/8 text-accent-ink transition-colors hover:bg-accent-ink/15"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <Link href="/admin" className="flex items-center gap-2">
            <HuluTeraLogo variant="on-dark" className="h-7 w-7" />
            <span className="font-display text-sm font-bold text-accent-ink">
              HuluTera Ops
            </span>
          </Link>
        </div>

        <Link
          href="/"
          className="inline-flex min-h-9 items-center gap-1 rounded-full border border-accent-ink/20 bg-accent-ink/8 px-3 text-[11px] font-semibold text-accent-ink"
        >
          <span>Live Site</span>
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </Link>
      </header>

      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          aria-hidden="true"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-brand/60 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Mobile Slide-Out Sidebar (< lg) */}
      <aside
        aria-label="Admin sidebar drawer"
        className={`fixed inset-y-0 left-0 z-50 w-72 overflow-y-auto bg-brand p-5 text-accent-ink shadow-modal transition-transform duration-200 ease-out lg:hidden ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {sidebarInner}
      </aside>

      {/* Desktop Fixed Left Sidebar (lg+) */}
      <aside
        aria-label="Admin sidebar"
        className="sticky top-0 hidden h-dvh w-64 shrink-0 overflow-y-auto border-r border-accent-ink/10 bg-brand p-5 text-accent-ink lg:block"
      >
        {sidebarInner}
      </aside>
    </>
  );
}
