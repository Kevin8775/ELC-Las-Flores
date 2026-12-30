import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import prismaPkg from "@prisma/client";
import { hash } from "bcryptjs";

// Mismo .env raíz que usa el backend en src/index.ts (../.env respecto de
// backend/), resuelto relativo al archivo para que funcione desde cualquier cwd.
const dir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(dir, "../../.env") });
dotenv.config({ path: path.resolve(dir, "../.env") });

const { PrismaClient, UserRole, EstadoGeneral, NivelAcademico, Turno } = prismaPkg;
const prisma = new PrismaClient();

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error(
      "DATABASE_URL no esta definido. Crea .env o .env.local con tu conexion de PostgreSQL antes de correr el seed."
    );
  }

  const email = process.env.ADMIN_EMAIL ?? "admin@elc.edu.ni";
  const password = process.env.ADMIN_PASSWORD ?? "Admin123*";
  const nombre = process.env.ADMIN_NAME ?? "Administrador";

  const passwordHash = await hash(password, 12);

  const user = await prisma.user.upsert({
    where: { email },
    update: {
      nombre,
      passwordHash,
      role: UserRole.ADMIN,
      activo: true,
    },
    create: {
      nombre,
      email,
      passwordHash,
      role: UserRole.ADMIN,
      activo: true,
    },
  });

  await prisma.admin.upsert({
    where: { userId: user.id },
    update: {
      nombre,
      correoElectronico: email,
      nivelAcceso: UserRole.ADMIN,
      estado: EstadoGeneral.ACTIVO,
    },
    create: {
      nombre,
      correoElectronico: email,
      nivelAcceso: UserRole.ADMIN,
      userId: user.id,
      estado: EstadoGeneral.ACTIVO,
    },
  });

  console.log("Admin listo:");
  console.log(`- email: ${email}`);
  console.log(`- password: ${password}`);

  // Create the 9 base groups (3 niveles × 3 turnos) con nombre libre.
  // El admin puede crear más desde el panel (ej. "Basico A", "Basico B").
  const niveles = [NivelAcademico.BASICO, NivelAcademico.INTERMEDIO, NivelAcademico.AVANZADO];
  const turnos = [Turno.MATUTINO, Turno.VESPERTINO, Turno.SABATINO];
  const nivelLabel = { BASICO: "Basico", INTERMEDIO: "Intermedio", AVANZADO: "Avanzado" };
  const turnoLabel = { MATUTINO: "Matutino", VESPERTINO: "Vespertino", SABATINO: "Sabatino" };

  for (const nivel of niveles) {
    for (const turno of turnos) {
      const nombre = `${nivelLabel[nivel]} ${turnoLabel[turno]}`;
      await prisma.grupo.upsert({
        where: { nombre },
        update: {
          nivel,
          turno,
          estado: EstadoGeneral.ACTIVO,
        },
        create: {
          nombre,
          nivel,
          turno,
          estado: EstadoGeneral.ACTIVO,
        },
      });
    }
  }

  console.log("Grupos creados: 9 grupos (3 niveles × 3 turnos)");

  // Link existing students to their groups based on nivel + turno
  const estudiantes = await prisma.estudiante.findMany({
    where: { estado: "ACTIVO" },
  });

  let linkedCount = 0;
  for (const estudiante of estudiantes) {
    // Puede haber varios grupos del mismo nivel/turno: se toma el primero.
    const grupo = await prisma.grupo.findFirst({
      where: { nivel: estudiante.nivel, turno: estudiante.turno, estado: "ACTIVO" },
      orderBy: { createdAt: "asc" },
    });

    if (grupo) {
      await prisma.estudiante.update({
        where: { id: estudiante.id },
        data: { grupoId: grupo.id },
      });
      linkedCount++;
    }
  }

  console.log(`Estudiantes vinculados a grupos: ${linkedCount}`);
}

main()
  .catch((error) => {
    console.error("Error en seed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
