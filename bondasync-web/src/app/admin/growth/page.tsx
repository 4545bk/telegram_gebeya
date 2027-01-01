import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminGrowthClient } from "@/components/admin/AdminGrowthClient";
import { isAdminAuthenticated, isAdminConfigured } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Growth & Viral Studio — HuluTera Admin",
  robots: { index: false, follow: false },
};

export default async function AdminGrowthPage() {
  const configured = isAdminConfigured();
  const authenticated = configured ? await isAdminAuthenticated() : false;
  if (!authenticated) {
    redirect("/admin");
  }

  return <AdminGrowthClient />;
}
