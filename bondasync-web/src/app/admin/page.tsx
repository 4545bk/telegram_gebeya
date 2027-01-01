import type { Metadata } from "next";
import { AdminDashboardClient } from "@/components/AdminDashboardClient";
import { isAdminAuthenticated, isAdminConfigured } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ops Admin — HuluTera",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const configured = isAdminConfigured();
  const authenticated = configured ? await isAdminAuthenticated() : false;

  return (
    <AdminDashboardClient
      configured={configured}
      initialAuthenticated={authenticated}
    />
  );
}
