"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { canAccessPanelPath, homeForRole } from "@/lib/access";

/**
 * Protege las rutas del panel. La sesión la valida el backend vía
 * /auth/me; el rol decide qué páginas puede abrir cada usuario (el
 * backend también aplica requireRole, esto evita UI rota y 403).
 */
export function AuthGuard({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname() ?? "/dashboard";

  const authorized = !!user && canAccessPanelPath(user.role, pathname);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (!canAccessPanelPath(user.role, pathname)) {
      router.replace(homeForRole(user.role));
    }
  }, [user, loading, pathname, router]);

  if (loading || !user || !authorized) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#1E3A5F] border-t-transparent" />
      </div>
    );
  }

  return <>{children}</>;
}
