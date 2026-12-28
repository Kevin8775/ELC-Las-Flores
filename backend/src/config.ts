// Validación de secretos al arrancar: si falta uno, el servidor NO debe
// arrancar en lugar de operar con valores por defecto conocidos (con un
// JWT_SECRET predecible cualquiera podría firmar tokens SUPER_ADMIN).
function requireEnv(name: string, minLength = 1): string {
  const value = process.env[name];
  if (!value || value.length < minLength) {
    console.error(
      `[config] Falta la variable de entorno ${name}` +
        (minLength > 1 ? ` (mínimo ${minLength} caracteres)` : "") +
        ". Corréctela en el entorno (Render) o en ../.env y vuelve a arrancar."
    );
    process.exit(1);
  }
  return value;
}

export const config = {
  port: parseInt(process.env.PORT ?? "4000", 10),
  get databaseUrl(): string {
    return requireEnv("DATABASE_URL");
  },
  get jwtSecret(): string {
    return requireEnv("JWT_SECRET", 32);
  },
};
