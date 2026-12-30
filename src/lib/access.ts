// Reglas de acceso al panel por rol. Se usan en el AuthGuard (protección
// de rutas), en el login (redirección inicial) y en el sidebar/header
// (qué enlaces se muestran). La autorización real siempre la valida el
// backend con requireRole; esto es para no mostrar UI rota ni datos que
// luego serían 403.
export const ADMIN_ROLES = ["ADMIN", "SUPER_ADMIN"];
export const PANEL_ROLES = ["ADMIN", "SUPER_ADMIN", "DOCENTE"];

export function isAdminRole(role?: string): boolean {
  return !!role && ADMIN_ROLES.includes(role);
}

/** Rutas del panel reservadas a administradores (gestión y finanzas). */
const ADMIN_PATHS =
  /^\/(estudiantes|docentes|pagos|noticias|slides|testimonios|comentarios|configuracion|reportes|usuarios)(\/|$)/;

export function canAccessPanelPath(role: string, pathname: string): boolean {
  if (role === "ESTUDIANTE") return false;
  if (ADMIN_PATHS.test(pathname)) return isAdminRole(role);
  return PANEL_ROLES.includes(role);
}

/** Destino tras iniciar sesión según el rol. */
export function homeForRole(role: string): string {
  return role === "ESTUDIANTE" ? "/" : "/dashboard";
}
