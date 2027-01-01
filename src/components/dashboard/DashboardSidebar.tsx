"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpenText,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  GraduationCap,
  LayoutDashboard,
  Library,
  Megaphone,
  MessageSquareText,
  ThumbsUp,
  User2,
  UserCog,
  Users2,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { homeForRole, isAdminRole, roleLabel } from "@/lib/access";
import { setSidebarCollapsed, useSidebarCollapsed } from "@/lib/sidebar";
import { cn } from "@/lib/utils";

type NavLink = { href: string; label: string; icon: LucideIcon };
type NavGroup = { title: string; links: NavLink[] };

// Enlaces agrupados por area para que la lista no sea un muro plano.
// Cada rol ve solo lo que su backend le permite usar.
const adminGroups: NavGroup[] = [
  {
    title: "General",
    links: [{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    title: "Académico",
    links: [
      { href: "/estudiantes", label: "Estudiantes", icon: Users2 },
      { href: "/docentes", label: "Docentes", icon: GraduationCap },
      { href: "/grupos", label: "Grupos", icon: BookOpenText },
    ],
  },
  {
    title: "Finanzas",
    links: [{ href: "/pagos", label: "Pagos", icon: CreditCard }],
  },
  {
    title: "Contenido",
    links: [
      { href: "/noticias", label: "Noticias", icon: Megaphone },
      { href: "/libros", label: "Libros", icon: Library },
      { href: "/testimonios", label: "Testimonios", icon: ThumbsUp },
      { href: "/comentarios", label: "Mensajes", icon: MessageSquareText },
    ],
  },
  {
    title: "Análisis",
    links: [{ href: "/reportes", label: "Reportes", icon: BarChart3 }],
  },
  {
    title: "Sistema",
    links: [{ href: "/usuarios", label: "Usuarios", icon: UserCog }],
  },
];

const docenteGroups: NavGroup[] = [
  {
    title: "Mi panel",
    links: [{ href: "/docente", label: "Panel docente", icon: LayoutDashboard }],
  },
  {
    title: "Mis clases",
    links: [{ href: "/grupos", label: "Grupos", icon: BookOpenText }],
  },
  {
    title: "Finanzas",
    links: [{ href: "/pagos", label: "Pagos", icon: CreditCard }],
  },
  {
    title: "Análisis",
    links: [{ href: "/docente/reportes", label: "Reportes", icon: BarChart3 }],
  },
];

const estudianteGroups: NavGroup[] = [
  {
    title: "Mi panel",
    links: [{ href: "/portal", label: "Mi panel", icon: LayoutDashboard }],
  },
];

export function DashboardSidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const collapsed = useSidebarCollapsed();
  const { user } = useAuth();
  const pathname = usePathname() ?? "";

  const admin = isAdminRole(user?.role);
  const groups = admin
    ? adminGroups
    : user?.role === "ESTUDIANTE"
      ? estudianteGroups
      : docenteGroups;
  const visibleLinks = groups.flatMap((group) => group.links);
  // El enlace activo es el prefijo mas largo que coincide con la ruta actual
  // (asi /reportes/deudores resalta Reportes y /docente/reportes no resalta
  // tambien Panel docente).
  const activeHref = visibleLinks
    .filter((link) => pathname === link.href || pathname.startsWith(`${link.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  // En el drawer movil el sidebar siempre se muestra expandido; el colapso
  // a iconos es solo de escritorio.
  const compact = collapsed && !open;
  const panelLabel = admin
    ? "Administración"
    : user?.role === "ESTUDIANTE"
      ? "Portal estudiante"
      : "Panel docente";
  const homeHref = user ? homeForRole(user.role) : "/dashboard";
  const initials = user?.nombre
    ?.split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const role = roleLabel(user?.role) || "Sin rol";

  let linkIndex = 0;

  return (
    <>
      <div
        className={cn(
          "fixed inset-0 z-30 bg-slate-950/60 backdrop-blur-sm lg:hidden print:hidden",
          "transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
          open ? "opacity-100" : "pointer-events-none opacity-0"
        )}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex h-screen flex-col border-r border-white/10 bg-[linear-gradient(180deg,#13273f_0%,#0f2238_100%)] text-white shadow-2xl shadow-slate-950/30 print:hidden",
          "transition-[width,translate] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
          open ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
          compact ? "w-20" : "w-72",
          open && "elc-sidebar--open"
        )}
        aria-label="Barra de navegación"
      >
        {/* Cabecera fija: marca + boton de colapsar */}
        <div
          className={cn(
            "flex shrink-0 flex-col gap-3 border-b border-white/10",
            compact ? "items-center px-3 py-4" : "px-5 py-5"
          )}
        >
          <div className={cn("flex w-full items-center", compact ? "justify-center" : "justify-between gap-2")}>
            <Link
              href={homeHref}
              onClick={onClose}
              title={compact ? "ELC Las Flores" : undefined}
              className="flex min-w-0 items-center gap-3 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-[#F4C430]"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white shadow-sm">
                <Image src="/LogoELCLFM.webp" alt="ELC Las Flores" width={44} height={44} className="h-full w-full object-contain p-0.5" />
              </span>
              {!compact && (
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">{panelLabel}</p>
                  <p className="truncate font-serif text-lg font-bold leading-tight">Las Flores</p>
                </div>
              )}
            </Link>

            {!compact && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/75 transition hover:bg-white/10 hover:text-white lg:flex"
                aria-label="Colapsar sidebar"
                title="Colapsar sidebar"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )}
          </div>

          {compact && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              className="flex h-9 w-full items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/75 transition hover:bg-white/10 hover:text-white"
              aria-label="Expandir sidebar"
              title="Expandir sidebar"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Area desplazable: aqui vive el scroll propio del menu */}
        <div className="elc-sidebar-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4">
          <nav aria-label="Menú principal" className="space-y-5">
            {groups.map((group, groupIndex) => (
              <div key={group.title}>
                {compact ? (
                  groupIndex > 0 && <div className="mx-auto mb-3 h-px w-8 bg-white/10" aria-hidden="true" />
                ) : (
                  <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-white/40">
                    {group.title}
                  </p>
                )}
                <div className="space-y-1">
                  {group.links.map((link) => {
                    const Icon = link.icon;
                    const active = pathname === link.href || activeHref === link.href;
                    const delayIndex = linkIndex++;
                    return (
                      <Link
                        key={link.href}
                        href={link.href}
                        onClick={onClose}
                        aria-current={active ? "page" : undefined}
                        title={compact ? link.label : undefined}
                        style={{ "--i": delayIndex } as CSSProperties}
                        className={cn(
                          "elc-sidebar-link group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-[#F4C430]",
                          compact && "justify-center px-0",
                          active
                            ? "bg-white/12 font-semibold text-white"
                            : "text-white/75 hover:bg-white/8 hover:text-white"
                        )}
                      >
                        {active && (
                          <span
                            className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-[#F4C430]"
                            aria-hidden="true"
                          />
                        )}
                        <Icon
                          className={cn(
                            "h-[18px] w-[18px] shrink-0 transition-colors",
                            active ? "text-[#F4C430]" : "text-white/55 group-hover:text-[#F4C430]"
                          )}
                          aria-hidden="true"
                        />
                        {!compact && <span className="truncate">{link.label}</span>}
                        {active && !compact && (
                          <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#F4C430]" aria-hidden="true" />
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Pie fijo: tarjeta del usuario de la sesion */}
        <div className={cn("shrink-0 border-t border-white/10", compact ? "p-3" : "p-4")}>
          {compact ? (
            <div
              title={`${user?.nombre ?? "Usuario"} · ${role}`}
              className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[#F4C430] text-sm font-bold text-[#1E3A5F]"
            >
              {initials || <User2 className="h-5 w-5" aria-hidden="true" />}
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-2xl bg-white/5 p-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F4C430] text-sm font-bold text-[#1E3A5F]">
                {initials || <User2 className="h-5 w-5" aria-hidden="true" />}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">{user?.nombre ?? "Usuario"}</p>
                <p className="truncate text-xs text-white/60">{role}</p>
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
