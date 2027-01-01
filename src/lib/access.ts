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
  /^\/(estudiantes|docentes|noticias|slides|testimonios|comentarios|configuracion|reportes|usuarios|libros)(\/|$)/;

const PORTAL_PATHS = /^\/portal(\/|$)/;

export function canAccessPanelPath(role: string, pathname: string): boolean {
  if (role === "ESTUDIANTE") return PORTAL_PATHS.test(pathname);
  if (!PANEL_ROLES.includes(role)) return false;
  if (PORTAL_PATHS.test(pathname)) return false;
  if (ADMIN_PATHS.test(pathname)) return isAdminRole(role);
  return true;
}

/** Etiqueta legible del rol para header, sidebar y menús. */
export function roleLabel(role?: string): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "Super administrador";
    case "ADMIN":
      return "Administrador";
    case "DOCENTE":
      return "Docente";
    case "ESTUDIANTE":
      return "Estudiante";
    default:
      return "";
  }
}

/** Destino tras iniciar sesión según el rol. */
export function homeForRole(role: string): string {
  if (role === "ESTUDIANTE") return "/portal";
  if (role === "DOCENTE") return "/docente";
  return "/dashboard";
}
