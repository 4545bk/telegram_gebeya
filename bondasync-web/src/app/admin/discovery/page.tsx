import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminDiscoveryClient } from "@/components/admin/AdminDiscoveryClient";
import { isAdminAuthenticated, isAdminConfigured } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Discovery Queue & Blocklist — HuluTera Admin",
  robots: { index: false, follow: false },
};

export default async function AdminDiscoveryPage() {
  const configured = isAdminConfigured();
  const authenticated = configured ? await isAdminAuthenticated() : false;
  if (!authenticated) {
    redirect("/admin");
  }

  return <AdminDiscoveryClient />;
}
