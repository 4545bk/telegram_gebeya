import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminShopsClient } from "@/components/admin/AdminShopsClient";
import { isAdminAuthenticated, isAdminConfigured } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shops & Channels — HuluTera Admin",
  robots: { index: false, follow: false },
};

export default async function AdminShopsPage() {
  const configured = isAdminConfigured();
  const authenticated = configured ? await isAdminAuthenticated() : false;
  if (!authenticated) {
    redirect("/admin");
  }

  return <AdminShopsClient />;
}
