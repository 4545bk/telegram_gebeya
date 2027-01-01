import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminSeoClient } from "@/components/AdminSeoClient";
import { isAdminAuthenticated, isAdminConfigured } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "SEO & IndexNow — HuluTera Admin",
  robots: { index: false, follow: false },
};

export default async function AdminSeoPage() {
  const configured = isAdminConfigured();
  const authenticated = configured ? await isAdminAuthenticated() : false;
  if (!authenticated) {
    redirect("/admin");
  }

  return <AdminSeoClient />;
}
