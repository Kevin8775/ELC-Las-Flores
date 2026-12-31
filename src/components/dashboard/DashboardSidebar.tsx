"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { BarChart3, BookOpenText, ChevronLeft, ChevronRight, CreditCard, GraduationCap, LayoutDashboard, Library, Megaphone, MessageSquareText, ThumbsUp, UserCog, Users2 } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { homeForRole, isAdminRole } from "@/lib/access";

const adminLinks = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/estudiantes", label: "Estudiantes", icon: Users2 },
  { href: "/docentes", label: "Docentes", icon: GraduationCap },
  { href: "/grupos", label: "Grupos", icon: BookOpenText },
  { href: "/pagos", label: "Pagos", icon: CreditCard },
  { href: "/testimonios", label: "Testimonios", icon: ThumbsUp },
  { href: "/comentarios", label: "Comentarios", icon: MessageSquareText },
  { href: "/noticias", label: "Noticias", icon: Megaphone },
  { href: "/libros", label: "Libros", icon: Library },
  { href: "/reportes", label: "Reportes", icon: BarChart3 },
  { href: "/usuarios", label: "Usuarios", icon: UserCog },
];

const docenteLinks = [
  { href: "/docente", label: "Panel docente", icon: LayoutDashboard },
  { href: "/grupos", label: "Grupos", icon: BookOpenText },
  { href: "/pagos", label: "Pagos", icon: CreditCard },
  { href: "/docente/reportes", label: "Reportes", icon: BarChart3 },
];

const estudianteLinks = [
  { href: "/portal", label: "Mi panel", icon: LayoutDashboard },
];

export function DashboardSidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [collapsed, setCollapsed] = useState(false);
  const { user } = useAuth();
  const pathname = usePathname() ?? "";

  // Cada rol ve solo lo que su backend le permite usar: el admin la gestión
  // completa, el docente su panel/grupos y el estudiante su propio portal.
  const admin = isAdminRole(user?.role);
  const visibleLinks =
    admin ? adminLinks : user?.role === "ESTUDIANTE" ? estudianteLinks : docenteLinks;
  // El enlace activo es el prefijo más largo que coincide con la ruta actual
  // (así /reportes/deudores resalta Reportes y /docente/reportes no resalta
  // también Panel docente).
  const activeHref = visibleLinks
    .filter((link) => pathname === link.href || pathname.startsWith(`${link.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const panelLabel = admin ? "Admin panel" : user?.role === "ESTUDIANTE" ? "Portal estudiante" : "Panel docente";
  const homeHref = user ? homeForRole(user.role) : "/dashboard";
  const blurb = admin
    ? "Gestiona estudiantes, pagos, noticias y reportes desde un solo lugar."
    : user?.role === "ESTUDIANTE"
      ? "Consulta tus notas, pagos y asistencia."
      : "Revisa tus grupos, captura notas y registra asistencia.";

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-sm lg:hidden print:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex h-screen flex-col border-r border-white/10 bg-[#13273f] text-white shadow-2xl shadow-slate-950/10 transition-all duration-300 print:hidden
          ${open ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
          ${collapsed ? "w-20 px-3 py-4" : "w-72 px-5 py-6"}
        `}
      >
        <div className="flex h-full flex-col">
          <div className="space-y-4">
            <div className={`flex items-center gap-2 ${collapsed ? "justify-center" : "justify-between"}`}>
              <Link href={homeHref} className={`flex min-w-0 items-center gap-3 ${collapsed ? "justify-center p-1" : "p-2"}`}>
                <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white/95 shadow-sm">
                  <Image src="/LogoELCLFM.webp" alt="ELC Las Flores" width={48} height={48} className="h-full w-full object-contain p-0.5" />
                </span>
                {!collapsed && (
                  <div className="min-w-0">
                    <p className="text-sm font-semibold tracking-[0.12em] text-white">{panelLabel}</p>
                    <h2 className="truncate font-serif text-lg font-bold">Las Flores</h2>
                  </div>
                )}
              </Link>

              <button
                type="button"
                onClick={() => setCollapsed((value) => !value)}
                className={`hidden lg:flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/80 transition hover:bg-white/10 ${collapsed ? "ml-0" : "shrink-0"}`}
                aria-label={collapsed ? "Expandir sidebar" : "Colapsar sidebar"}
              >
                {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex-1">
            <nav className="mt-8 space-y-2">
              {visibleLinks.map((link) => {
                const Icon = link.icon;
                const active = pathname === link.href || activeHref === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={onClose}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-2xl px-3 py-3 text-sm transition ${collapsed ? "justify-center px-0" : ""} ${
                      active
                        ? "bg-white/15 font-semibold text-white"
                        : "text-white/85 hover:bg-white/10 hover:text-white"
                    }`}
                    title={collapsed ? link.label : undefined}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-[#F4C430]" />
                    {!collapsed && <span>{link.label}</span>}
                  </Link>
                );
              })}
            </nav>
          </div>

          {!collapsed && (
            <div className="mt-8 rounded-3xl border border-white/10 bg-white/5 p-4">
              <p className="text-sm font-semibold text-white">Control central</p>
              <p className="mt-2 text-sm leading-6 text-white/70">{blurb}</p>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
