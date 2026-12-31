import { config as dotenvConfig } from "dotenv";
dotenvConfig({ path: "../.env" });

import express from "express";
import cors from "cors";
import { config } from "./config";
import { authRouter } from "./routes/auth";
import { estudiantesRouter } from "./routes/estudiantes";
import { docentesRouter } from "./routes/docentes";
import { pagosRouter } from "./routes/pagos";
import { controlPagosRouter } from "./routes/control-pagos";
import { gruposRouter } from "./routes/grupos";
import { dashboardRouter } from "./routes/dashboard";
import { noticiasRouter } from "./routes/noticias";
import { configuracionRouter } from "./routes/configuracion";
import { testimoniosRouter } from "./routes/testimonios";
import { comentariosRouter } from "./routes/comentarios";
import { slidesRouter } from "./routes/slides";
import { recuperacionRouter } from "./routes/recuperacion";
import { notasRouter } from "./routes/notas";
import { usuariosRouter } from "./routes/usuarios";
import { asistenciaRouter } from "./routes/asistencia";
import { panelRouter } from "./routes/panel";
import { reportesRouter } from "./routes/reportes";
import { librosRouter } from "./routes/libros";
import { rateLimit } from "./middleware/rate-limit";

// Validar configuración al arrancar: los getters de config llaman a
// process.exit(1) si faltan DATABASE_URL o JWT_SECRET (mínimo 32 chars).
// Evaluarlos aquí hace que un secreto inválido falle el deploy con el
// mensaje visible en los logs, en lugar de tumbar la instancia recién en
// la primera petición autenticada (justo al iniciar sesión).
console.log(`Configuración validada (puerto ${config.port}, JWT_SECRET de ${config.jwtSecret.length} caracteres).`);
void config.databaseUrl;

const app = express();

// Render corre detrás de su proxy: sin esto req.ip sería el IP del proxy y
// el rate limit castigaría a todos los usuarios por igual.
app.set("trust proxy", 1);

const allowedOrigins = ["http://localhost:3000"];
if (process.env.FRONTEND_URL) {
  allowedOrigins.push(process.env.FRONTEND_URL);
}

app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json());

// Fuerza bruta contra /login (8 intentos cada 15 min por IP+correo) y
// enumeración/abuso de la recuperación de contraseña (3 cada 15 min).
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 8,
  keyPrefix: "login",
  message: "Demasiados intentos de inicio de sesión",
});
const recoveryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 3,
  keyPrefix: "recovery",
  message: "Demasiadas solicitudes de recuperación de contraseña",
});
app.use("/api/auth/login", loginLimiter);
app.use("/api/auth/forgot-password", recoveryLimiter);
app.use("/api/auth/reset-password", recoveryLimiter);

app.use("/api/auth", authRouter);
app.use("/api/auth", recuperacionRouter);
app.use("/api/estudiantes", estudiantesRouter);
app.use("/api/docentes", docentesRouter);
app.use("/api/pagos", pagosRouter);
app.use("/api/control-pagos", controlPagosRouter);
app.use("/api/grupos", gruposRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/noticias", noticiasRouter);
app.use("/api/configuracion", configuracionRouter);
app.use("/api/testimonios", testimoniosRouter);
app.use("/api/comentarios", comentariosRouter);
app.use("/api/slides", slidesRouter);
app.use("/api/notas", notasRouter);
app.use("/api/usuarios", usuariosRouter);
app.use("/api/asistencia", asistenciaRouter);
app.use("/api/panel", panelRouter);
app.use("/api/reportes", reportesRouter);
app.use("/api/libros", librosRouter);

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

// Rutas de API desconocidas en JSON (no el HTML de error de Express).
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Ruta no encontrada" });
});

// Red de seguridad para errores síncronos que lleguen a next(err).
// Express solo reconoce manejadores de error con 4 argumentos, por eso
// `next` se declara aunque no se use.
app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  void next;
  console.error(err);
  res.status(500).json({ error: "Error interno del servidor" });
});

app.listen(config.port, () => {
  console.log(`Backend corriendo en http://localhost:${config.port}`);
});
