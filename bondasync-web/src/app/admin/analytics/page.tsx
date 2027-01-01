import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminAnalyticsClient } from "@/components/AdminAnalyticsClient";
import { isAdminAuthenticated, isAdminConfigured } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Traffic & Geo Analytics — HuluTera Admin",
  robots: { index: false, follow: false },
};

export default async function AdminAnalyticsPage() {
  const configured = isAdminConfigured();
  const authenticated = configured ? await isAdminAuthenticated() : false;
  if (!authenticated) {
    redirect("/admin");
  }

  return <AdminAnalyticsClient />;
}
