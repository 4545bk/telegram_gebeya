import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminListingsClient } from "@/components/admin/AdminListingsClient";
import { isAdminAuthenticated, isAdminConfigured } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Catalog Quality & Safety — HuluTera Admin",
  robots: { index: false, follow: false },
};

export default async function AdminListingsPage() {
  const configured = isAdminConfigured();
  const authenticated = configured ? await isAdminAuthenticated() : false;
  if (!authenticated) {
    redirect("/admin");
  }

  return <AdminListingsClient />;
}
