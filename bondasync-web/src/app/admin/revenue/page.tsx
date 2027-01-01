import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminRevenueClient } from "@/components/admin/AdminRevenueClient";
import { isAdminAuthenticated, isAdminConfigured } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Revenue, Lead Value & Audit Log — HuluTera Admin",
  robots: { index: false, follow: false },
};

export default async function AdminRevenuePage() {
  const configured = isAdminConfigured();
  const authenticated = configured ? await isAdminAuthenticated() : false;
  if (!authenticated) {
    redirect("/admin");
  }

  return <AdminRevenueClient />;
}
