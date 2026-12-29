import type { Metadata } from "next";
import { AdminDashboardClient } from "@/components/AdminDashboardClient";
import { SiteHeader } from "@/components/SiteHeader";
import { isAdminAuthenticated, isAdminConfigured } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ops Admin — Telegram Gebeya",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const configured = isAdminConfigured();
  const authenticated = configured ? await isAdminAuthenticated() : false;

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <SiteHeader compact />
      <AdminDashboardClient
        configured={configured}
        initialAuthenticated={authenticated}
      />
    </div>
  );
}
