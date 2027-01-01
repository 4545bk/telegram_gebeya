import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminPushClient } from "@/components/AdminPushClient";
import { isAdminAuthenticated, isAdminConfigured } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Push & Broadcast Studio — HuluTera Admin",
  robots: { index: false, follow: false },
};

export default async function AdminPushPage() {
  const configured = isAdminConfigured();
  const authenticated = configured ? await isAdminAuthenticated() : false;
  if (!authenticated) {
    redirect("/admin");
  }

  return <AdminPushClient />;
}
