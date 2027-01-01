import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminSyncClient } from "@/components/admin/AdminSyncClient";
import { isAdminAuthenticated, isAdminConfigured } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pipeline & Supply Gap Matrix — HuluTera Admin",
  robots: { index: false, follow: false },
};

export default async function AdminSyncPage() {
  const configured = isAdminConfigured();
  const authenticated = configured ? await isAdminAuthenticated() : false;
  if (!authenticated) {
    redirect("/admin");
  }

  return <AdminSyncClient />;
}
