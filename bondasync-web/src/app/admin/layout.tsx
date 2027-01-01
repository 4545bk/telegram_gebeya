import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { SiteHeader } from "@/components/SiteHeader";
import { isAdminAuthenticated, isAdminConfigured } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const configured = isAdminConfigured();
  const authenticated = configured ? await isAdminAuthenticated() : false;

  if (!authenticated) {
    return (
      <div className="min-h-dvh bg-canvas text-ink">
        <SiteHeader compact />
        {children}
      </div>
    );
  }

  return <AdminShell>{children}</AdminShell>;
}
