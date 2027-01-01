"use client";

export type AdminSection =
  | "overview"
  | "shops"
  | "discovery"
  | "listings"
  | "sync"
  | "analytics"
  | "growth"
  | "seo"
  | "revenue"
  | "push";

/**
 * Legacy top-bar navigation component kept exported for backwards compatibility.
 * Navigation now lives inside the persistent left-hand `AdminSidebar` in `admin/layout.tsx`.
 */
export function AdminNavBar({ active: _active }: { active: AdminSection }) {
  return null;
}
