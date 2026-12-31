import { NextResponse, type NextRequest } from "next/server";

/**
 * Protección server-side de las rutas del panel: sin cookie de sesión
 * no se sirve el HTML (antes la única barrera era client-side con
 * AuthGuard). La validez del token la verifica el backend vía /auth/me
 * una vez cargada la página; aquí solo se comprueba presencia para
 * mantener el proxy rápido y sin dependencias.
 */
export function proxy(request: NextRequest) {
  const hasSession = request.cookies.has("session_token");

  if (!hasSession) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/estudiantes/:path*",
    "/docentes/:path*",
    "/grupos/:path*",
    "/pagos/:path*",
    "/noticias/:path*",
    "/slides/:path*",
    "/testimonios/:path*",
    "/comentarios/:path*",
    "/configuracion/:path*",
    "/reportes/:path*",
    "/libros/:path*",
    "/usuarios/:path*",
    "/docente/:path*",
    "/portal/:path*",
  ],
};
