"use client";

import Link from "next/link";
import { BarChart3, BellRing, Globe, LayoutDashboard } from "lucide-react";

export type AdminSection = "overview" | "analytics" | "seo" | "push";

const NAV_ITEMS: Array<{
  id: AdminSection;
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: "overview", href: "/admin", label: "Ops Overview", icon: LayoutDashboard },
  { id: "analytics", href: "/admin/analytics", label: "Traffic & Geo", icon: BarChart3 },
  { id: "seo", href: "/admin/seo", label: "SEO & IndexNow", icon: Globe },
  { id: "push", href: "/admin/push", label: "Push & Broadcast", icon: BellRing },
];

export function AdminNavBar({ active }: { active: AdminSection }) {
  return (
    <nav
      aria-label="Admin sections"
      className="no-scrollbar mb-6 flex items-center gap-2 overflow-x-auto rounded-2xl border border-line bg-surface p-1.5"
    >
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = item.id === active;
        return (
          <Link
            key={item.id}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors ${
              isActive
                ? "bg-accent text-accent-ink shadow-xs"
                : "text-ink-2 hover:bg-surface-2 hover:text-ink"
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
