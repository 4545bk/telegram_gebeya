import type { ReactNode } from "react";
import { AdminSidebar } from "./AdminSidebar";

export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas text-ink lg:flex">
      <AdminSidebar />
      <div className="min-w-0 flex-1 pb-24 lg:pb-12">{children}</div>
    </div>
  );
}
