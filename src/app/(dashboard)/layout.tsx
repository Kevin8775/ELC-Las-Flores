"use client";

import { useState } from "react";
import { Toaster } from "sonner";
import { DashboardSidebar } from "@/components/dashboard/DashboardSidebar";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { AuthGuard } from "@/components/dashboard/AuthGuard";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useTheme } from "@/lib/theme";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { theme } = useTheme();

  return (
    <AuthGuard>
      <Toaster position="top-right" richColors theme={theme} />
      <ConfirmDialog />
      <div className="elc-app-bg min-h-screen bg-[linear-gradient(180deg,#eef4fb_0%,#f8fbff_100%)] print:bg-white">
        <div className="flex">
          <DashboardSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
          <div className="min-w-0 flex-1 lg:ml-72 print:ml-0">
            <div className="bg-transparent px-4 pt-4 md:px-8 md:pt-8 print:p-0">
              <div className="mx-auto max-w-7xl">
                <DashboardHeader onToggleSidebar={() => setSidebarOpen((v) => !v)} />
                {children}
              </div>
            </div>
          </div>
        </div>
      </div>
    </AuthGuard>
  );
}
