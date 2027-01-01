// Batería de humo: reglas de negocio de pagos/batch/docentes contra la API
// y el flujo del panel con Playwright (login, edición de pago sin pisar
// montos, MultiStepForm sin mezclar datos, cero errores JS).
//
// Requisitos: backend en :4000 y frontend en :3000 corriendo. Si alguno no
// responde, sus casos se omiten en vez de fallar (para poder correr
// `npm test` en un checkout limpio).
import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const API = "http://localhost:4000/api";
const FRONT = "http://localhost:3000";

const backendUp = await fetch(`${API}/health`)
  .then((r) => r.ok)
  .catch(() => false);
const frontendUp = await fetch(FRONT)
  .then((r) => r.ok)
  .catch(() => false);

const skipApi = backendUp ? false : `Backend no disponible en ${API}`;
const skipE2E = !backendUp
  ? `Backend no disponible en ${API}`
  : frontendUp
    ? false
    : `Frontend no disponible en ${FRONT}`;

async function hit(method, path, token, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    // 204 u otra respuesta sin cuerpo
  }
  return { status: res.status, data };
}

// Un check por subtest: el padre sigue aunque un caso falle.
const check = (t, name, ok, extra = "") =>
  t.test(name, () => {
    assert.ok(ok, extra || name);
  });

test("smoke: API de pagos/docentes y E2E del panel", { skip: skipApi }, async (t) => {
  const login = await hit("POST", "/auth/login", null, {
    email: "admin@elc.edu.ni",
    password: "Admin123*",
  });
  await check(t, "login admin", login.status === 200, String(login.status));
  if (login.status !== 200) return;
  const token = login.data.token;

  // ---------- grupos con nombre libre ----------
  {
    const sufijo = Date.now().toString(36);
    const nombreGrupo = `Test Grupo ${sufijo}`;
    const gCreate = await hit("POST", "/grupos", token, {
      nombre: nombreGrupo,
      nivel: "BASICO",
      turno: "MATUTINO",
    });
    await check(t, "grupo: crear -> 201", gCreate.status === 201, `${gCreate.status} ${gCreate.data?.error || ""}`);
    const gid = gCreate.data?.grupo?.id;
    if (gid) {
      await check(t, "grupo: devuelve nombre", gCreate.data?.grupo?.nombre === nombreGrupo);
      const gDup = await hit("POST", "/grupos", token, {
        nombre: nombreGrupo,
        nivel: "AVANZADO",
        turno: "VESPERTINO",
      });
      await check(t, "grupo: nombre duplicado -> 409", gDup.status === 409, String(gDup.status));

      const gList = await hit("GET", "/grupos", token);
      const grupos = gList.data?.grupos || [];
      await check(
        t,
        "grupo: aparece en el listado con nombre",
        grupos.some((g) => g.id === gid && g.nombre === nombreGrupo)
      );
      await check(
        t,
        "grupo: todos traen nombre",
        grupos.every((g) => typeof g.nombre === "string" && g.nombre.length > 0)
      );
      const conEstudiantes = grupos.find((g) => g.estudianteCount > 0 && g.id !== gid);
      if (conEstudiantes) {
        const gBlocked = await hit("DELETE", `/grupos/${conEstudiantes.id}`, token);
        await check(t, "grupo: con estudiantes activos -> 409", gBlocked.status === 409, String(gBlocked.status));
      }

      const gPut = await hit("PUT", `/grupos/${gid}`, token, {
        nombre: `${nombreGrupo} B`,
        turno: "VESPERTINO",
      });
      await check(
        t,
        "grupo: editar -> 200",
        gPut.status === 200 &&
          gPut.data?.grupo?.nombre === `${nombreGrupo} B` &&
          gPut.data?.grupo?.turno === "VESPERTINO",
        `${gPut.status} ${gPut.data?.error || ""}`
      );
      const gDel = await hit("DELETE", `/grupos/${gid}`, token);
      await check(t, "grupo: eliminar vacio -> 204", gDel.status === 204, String(gDel.status));
      const gDel2 = await hit("DELETE", `/grupos/${gid}`, token);
      await check(t, "grupo: eliminar inexistente -> 404", gDel2.status === 404, String(gDel2.status));
    }
  }

  const est = await hit("GET", "/estudiantes", token);
  const nahomi =
    (est.data.estudiantes || []).find((e) => e.nombre.includes("Nahomi")) ||
    est.data.estudiantes[0];
  await check(t, "estudiante de prueba", !!nahomi, nahomi?.nombre);
  if (!nahomi) return;
  const eid = nahomi.id;

  const feb = {
    estudianteId: eid,
    mes: 2,
    anio: 2028,
    tipoPago: "MENSUAL",
    metodoPago: "EFECTIVO",
    fechaVencimiento: "2028-02-28",
    estadoPago: "PAGADO",
    monto: 1,
    montoPagado: 1,
    saldo: 0,
    concepto: "x",
  };
  const createdIds = [];
  const cleanupLibros = [];

  try {
    // Fixtures de corridas anteriores (anio 2028 = datos de prueba): sin
    // esta limpieza el primer batch falla porque ya existe la mensual.
    const prevPagos = await hit("GET", "/pagos", token);
    for (const p of (prevPagos.data?.pagos || []).filter(
      (p) => p.estudianteId === eid && p.anio >= 2028
    )) {
      await hit("DELETE", `/pagos/${p.id}`, token);
    }

    // ---------- A. batch semanal PAGADO ----------
    const batchBody = {
      pagos: [0, 1].map((i) => ({
        estudianteId: eid,
        tipoPago: "SEMANAL",
        concepto: `Sabado ${4 + i * 7} de Febrero 2028`,
        mes: 2,
        anio: 2028,
        monto: 125,
        montoPagado: 125,
        saldo: 0,
        estadoPago: "PAGADO",
        metodoPago: "EFECTIVO",
        fechaVencimiento: "2028-02-28",
      })),
    };
    const batch = await hit("POST", "/pagos/batch", token, batchBody);
    await check(t, "batch semanal → 201", batch.status === 201, `${batch.status} ${batch.data?.error || ""}`);
    const bPagos = batch.data?.pagos || [];
    createdIds.push(...bPagos.map((p) => p.id));
    await check(
      t,
      "batch: montos 125/125/saldo 0",
      bPagos.length === 2 &&
        bPagos.every((p) => Number(p.monto) === 125 && Number(p.montoPagado) === 125 && Number(p.saldo) === 0),
      JSON.stringify(bPagos.map((p) => [p.monto, p.montoPagado, p.saldo]))
    );
    await check(
      t,
      "batch: estados PAGADO",
      bPagos.every((p) => p.estadoPago === "PAGADO"),
      bPagos.map((p) => p.estadoPago).join(",")
    );
    await check(
      t,
      "batch: recibos distintos",
      new Set(bPagos.map((p) => p.recibo)).size === bPagos.length
    );

    // ---------- B. mensual con abono de semanales (sin doble conteo) ----------
    const mensual = await hit("POST", "/pagos", token, { ...feb, montoPagado: 500 });
    await check(t, "mensual con semanales → 201", mensual.status === 201, `${mensual.status} ${mensual.data?.error || ""}`);
    const m1 = mensual.data?.pago;
    if (m1) createdIds.push(m1.id);
    await check(t, "mensual: monto = 500 (4 sabados)", !!m1 && Number(m1.monto) === 500, m1 && String(m1.monto));
    await check(
      t,
      "mensual: pagado = 250 (500-250 abono)",
      !!m1 && Number(m1.montoPagado) === 250,
      m1 && String(m1.montoPagado)
    );
    await check(
      t,
      "mensual: saldo 0 y PAGADO",
      !!m1 && Number(m1.saldo) === 0 && m1.estadoPago === "PAGADO",
      m1 && `${m1.saldo}/${m1.estadoPago}`
    );
    await check(
      t,
      "mensual: concepto normalizado",
      !!m1 && m1.concepto === "Mensualidad Febrero 2028",
      m1?.concepto
    );

    // ---------- C. semanal bloqueado si ya existe la mensual ----------
    const dup = await hit("POST", "/pagos/batch", token, batchBody);
    await check(t, "batch semanal con mensual → 400", dup.status === 400, String(dup.status));

    // ---------- D. mensual PENDIENTE se respeta ----------
    const pend = await hit("POST", "/pagos", token, {
      ...feb,
      mes: 3,
      concepto: "x",
      estadoPago: "PENDIENTE",
      montoPagado: 0,
      fechaVencimiento: "2028-03-31",
    });
    await check(t, "mensual PENDIENTE → 201", pend.status === 201, `${pend.status} ${pend.data?.error || ""}`);
    const m2 = pend.data?.pago;
    if (m2) createdIds.push(m2.id);
    await check(t, "mensual PENDIENTE: estado intacto", !!m2 && m2.estadoPago === "PENDIENTE", m2?.estadoPago);
    await check(
      t,
      "mensual PENDIENTE: pagado 0 / saldo 500",
      !!m2 && Number(m2.montoPagado) === 0 && Number(m2.saldo) === 500,
      m2 && `${m2.montoPagado}/${m2.saldo}`
    );

    // ---------- E. batch PENDIENTE: sin dinero cobrado ----------
    const batchP = await hit("POST", "/pagos/batch", token, {
      pagos: [0, 1].map((i) => ({
        estudianteId: eid,
        tipoPago: "SEMANAL",
        concepto: `Sabado ${1 + i * 7} de Abril 2028`,
        mes: 4,
        anio: 2028,
        monto: 125,
        montoPagado: 125,
        saldo: 0,
        estadoPago: "PENDIENTE",
        metodoPago: "EFECTIVO",
        fechaVencimiento: "2028-04-30",
      })),
    });
    await check(t, "batch PENDIENTE → 201", batchP.status === 201, `${batchP.status} ${batchP.data?.error || ""}`);
    const bp = batchP.data?.pagos || [];
    createdIds.push(...bp.map((p) => p.id));
    await check(
      t,
      "batch PENDIENTE: pagado 0 / saldo 125",
      bp.length === 2 && bp.every((p) => Number(p.montoPagado) === 0 && Number(p.saldo) === 125),
      JSON.stringify(bp.map((p) => [p.montoPagado, p.saldo, p.estadoPago]))
    );

    // ---------- F. mensual PARCIAL no se convierte en semanal ----------
    const parc = await hit("POST", "/pagos", token, {
      ...feb,
      mes: 5,
      concepto: "x",
      estadoPago: "PARCIAL",
      montoPagado: 100,
      fechaVencimiento: "2028-05-31",
    });
    await check(t, "mensual PARCIAL → 201", parc.status === 201, `${parc.status} ${parc.data?.error || ""}`);
    const m3 = parc.data?.pago;
    if (m3) createdIds.push(m3.id);
    await check(t, "mensual PARCIAL: sigue MENSUAL", !!m3 && m3.tipoPago === "MENSUAL", m3?.tipoPago);
    await check(
      t,
      "mensual PARCIAL: 100 pagado / 400 saldo",
      !!m3 && Number(m3.montoPagado) === 100 && Number(m3.saldo) === 400,
      m3 && `${m3.montoPagado}/${m3.saldo}`
    );
    await check(t, "mensual PARCIAL: estado PARCIAL", !!m3 && m3.estadoPago === "PARCIAL", m3?.estadoPago);

    // ---------- G. PUT preserva el estado elegido ----------
    if (m2) {
      const put = await hit("PUT", `/pagos/${m2.id}`, token, { estadoPago: "VENCIDO" });
      await check(
        t,
        "PUT → VENCIDO respetado",
        put.status === 200 && put.data?.pago?.estadoPago === "VENCIDO",
        put.data?.pago?.estadoPago
      );
      const put2 = await hit("PUT", `/pagos/${m2.id}`, token, {
        estadoPago: "PENDIENTE",
        montoPagado: 0,
        saldo: 500,
      });
      await check(
        t,
        "PUT → vuelve a PENDIENTE",
        put2.status === 200 && put2.data?.pago?.estadoPago === "PENDIENTE",
        put2.data?.pago?.estadoPago
      );
    }

    // ---------- H. delete de docentes (antes P2025) ----------
    const prevList = await hit("GET", "/docentes", token);
    for (const d of (prevList.data?.docentes || []).filter(
      (x) => x.correoElectronico === "borrable-test@elc.edu.ni"
    )) {
      await hit("DELETE", `/docentes/${d.id}`, token);
    }

    const doc = await hit("POST", "/docentes", token, {
      nombre: "Docente Borrable",
      correoElectronico: "borrable-test@elc.edu.ni",
    });
    await check(t, "crear docente → 201", doc.status === 201, `${doc.status} ${doc.data?.error || ""}`);
    const dupDoc = await hit("POST", "/docentes", token, {
      nombre: "Otro",
      correoElectronico: "borrable-test@elc.edu.ni",
    });
    await check(t, "correo duplicado → 409", dupDoc.status === 409, String(dupDoc.status));
    const docId = doc.data?.docente?.id;
    if (docId) {
      const del = await hit("DELETE", `/docentes/${docId}`, token);
      await check(t, "delete docente → 204", del.status === 204, String(del.status));
      const list = await hit("GET", "/docentes", token);
      await check(
        t,
        "docente ya no aparece",
        !(list.data?.docentes || []).some((d) => d.id === docId)
      );
      const del2 = await hit("DELETE", `/docentes/${docId}`, token);
      await check(t, "delete docente inexistente → 404", del2.status === 404, String(del2.status));
    }

    // ---------- I. usuarios (Lote 7) ----------
    {
      const sufijo = Date.now().toString(36);
      const usuariosList = await hit("GET", "/usuarios", token);
      await check(t, "usuarios: listar -> 200", usuariosList.status === 200, String(usuariosList.status));
      const lista = usuariosList.data?.usuarios || [];
      await check(
        t,
        "usuarios: nunca expone passwordHash",
        lista.length > 0 && lista.every((u) => !("passwordHash" in u))
      );

      const crearAdmin = await hit("POST", "/usuarios", token, {
        nombre: "Admin Intruso",
        email: `admin-test-${sufijo}@elc.edu.ni`,
        password: "Admin123*",
        role: "ADMIN",
      });
      await check(
        t,
        "usuarios: ADMIN no puede crear ADMIN -> 403",
        crearAdmin.status === 403,
        String(crearAdmin.status)
      );

      const crearEstSinVincular = await hit("POST", "/usuarios", token, {
        nombre: "Est Sin Vinculo",
        email: `est-test-${sufijo}@elc.edu.ni`,
        password: "Estudiante123*",
        role: "ESTUDIANTE",
      });
      await check(
        t,
        "usuarios: ESTUDIANTE sin estudianteId -> 400",
        crearEstSinVincular.status === 400,
        String(crearEstSinVincular.status)
      );

      const emailDocente = `docente-usuario-${sufijo}@elc.edu.ni`;
      const crearDoc = await hit("POST", "/usuarios", token, {
        nombre: "Docente Usuario Test",
        email: emailDocente,
        password: "Docente123*",
        role: "DOCENTE",
      });
      await check(
        t,
        "usuarios: crear DOCENTE -> 201",
        crearDoc.status === 201 && crearDoc.data?.usuario?.role === "DOCENTE",
        `${crearDoc.status} ${crearDoc.data?.error || ""}`
      );
      const uid = crearDoc.data?.usuario?.id;

      if (uid) {
        const dup = await hit("POST", "/usuarios", token, {
          nombre: "Duplicado",
          email: emailDocente,
          password: "Docente123*",
          role: "DOCENTE",
        });
        await check(t, "usuarios: correo duplicado -> 409", dup.status === 409, String(dup.status));

        const loginNuevo = await hit("POST", "/auth/login", null, {
          email: emailDocente,
          password: "Docente123*",
        });
        await check(t, "usuarios: la cuenta nueva puede iniciar sesion", loginNuevo.status === 200, String(loginNuevo.status));

        const desactivar = await hit("PUT", `/usuarios/${uid}`, token, { activo: false });
        await check(
          t,
          "usuarios: desactivar cuenta -> 200",
          desactivar.status === 200 && desactivar.data?.usuario?.activo === false,
          `${desactivar.status} ${desactivar.data?.error || ""}`
        );
        const loginDesactivada = await hit("POST", "/auth/login", null, {
          email: emailDocente,
          password: "Docente123*",
        });
        await check(
          t,
          "usuarios: cuenta desactivada no inicia sesion",
          loginDesactivada.status >= 400,
          String(loginDesactivada.status)
        );
        if (loginNuevo.data?.token) {
          const conTokenViejo = await hit("GET", "/estudiantes", loginNuevo.data.token);
          await check(
            t,
            "usuarios: token viejo de cuenta desactivada -> 401",
            conTokenViejo.status === 401,
            String(conTokenViejo.status)
          );
        }

        const autoDesactivar = await hit("PUT", `/usuarios/${login.data.user.id}`, token, {
          activo: false,
        });
        await check(
          t,
          "usuarios: no puedes desactivar tu propia cuenta -> 400",
          autoDesactivar.status === 400,
          String(autoDesactivar.status)
        );

        // Limpieza: el perfil docente tiene la cuenta vinculada; borrar el
        // docente elimina tambien su User en cascada.
        const docentesList = await hit("GET", "/docentes", token);
        const perfil = (docentesList.data?.docentes || []).find(
          (d) => d.correoElectronico === emailDocente
        );
        if (perfil) {
          const delDoc = await hit("DELETE", `/docentes/${perfil.id}`, token);
          await check(t, "usuarios: limpiar docente de prueba -> 204", delDoc.status === 204, String(delDoc.status));
        }
        const tras = await hit("GET", "/usuarios", token);
        await check(
          t,
          "usuarios: cuenta eliminada con el docente",
          !(tras.data?.usuarios || []).some((u) => u.id === uid)
        );
      }
    }

    // ---------- J. paneles docente y estudiante (Lote 8) ----------
    {
      const sufijo = Date.now().toString(36);
      const emailDoc = `docente-panel-${sufijo}@elc.edu.ni`;
      const emailEst = `estudiante-panel-${sufijo}@elc.edu.ni`;

      const dCreate = await hit("POST", "/docentes", token, {
        nombre: "Docente Panel Test",
        correoElectronico: emailDoc,
      });
      await check(t, "panel: crear perfil docente -> 201", dCreate.status === 201, `${dCreate.status} ${dCreate.data?.error || ""}`);
      await check(
        t,
        "panel: perfil docente ya no crea cuenta automática",
        dCreate.data?.docente && !dCreate.data.docente.user
      );
      const docenteId = dCreate.data?.docente?.id;

      const uDoc = await hit("POST", "/usuarios", token, {
        nombre: "Docente Panel Test",
        email: emailDoc,
        password: "Docente123*",
        role: "DOCENTE",
      });
      await check(
        t,
        "panel: cuenta docente vinculada al perfil -> 201",
        uDoc.status === 201 && uDoc.data?.usuario?.docente?.id === docenteId,
        `${uDoc.status} ${uDoc.data?.error || ""}`
      );

      const loginDoc = await hit("POST", "/auth/login", null, { email: emailDoc, password: "Docente123*" });
      await check(t, "panel: login docente", loginDoc.status === 200, String(loginDoc.status));
      const tokenDoc = loginDoc.data?.token;

      const gCreate = await hit("POST", "/grupos", token, {
        nombre: `Grupo Panel ${sufijo}`,
        nivel: "BASICO",
        turno: "MATUTINO",
      });
      const gid = gCreate.data?.grupo?.id;
      await check(t, "panel: crear grupo de prueba -> 201", gCreate.status === 201 && !!gid, String(gCreate.status));

      if (gid && docenteId) {
        const assign = await hit("POST", `/grupos/${gid}/assign-teacher`, token, { docenteId });
        await check(
          t,
          "panel: asignar docente al grupo",
          assign.status === 200 && assign.data?.success === true,
          `${assign.status} ${assign.data?.error || ""}`
        );
      }

      const eCreate = await hit("POST", "/estudiantes", token, {
        nombre: "Estudiante Panel Test",
        fechaNacimiento: "2010-05-10",
        genero: "F",
        direccion: "Managua",
        nivel: "BASICO",
        turno: "MATUTINO",
        tutorNombre: "Tutor Panel",
        tutorParentesco: "Madre",
        tutorTelefono: "88888888",
        grupoId: gid,
      });
      await check(
        t,
        "panel: crear estudiante en grupo específico -> 201",
        eCreate.status === 201 && eCreate.data?.estudiante?.grupoId === gid,
        `${eCreate.status} ${eCreate.data?.error || ""}`
      );
      const estId = eCreate.data?.estudiante?.id;

      const uEst = await hit("POST", "/usuarios", token, {
        nombre: "Estudiante Panel Test",
        email: emailEst,
        password: "Estudiante123*",
        role: "ESTUDIANTE",
        estudianteId: estId,
      });
      await check(
        t,
        "panel: cuenta estudiante vinculada -> 201",
        uEst.status === 201 && uEst.data?.usuario?.estudiante?.id === estId,
        `${uEst.status} ${uEst.data?.error || ""}`
      );
      const loginEst = await hit("POST", "/auth/login", null, { email: emailEst, password: "Estudiante123*" });
      await check(t, "panel: login estudiante", loginEst.status === 200, String(loginEst.status));
      const tokenEst = loginEst.data?.token;

      if (gid && estId && tokenDoc && tokenEst) {
        const panelDoc = await hit("GET", "/panel/docente", tokenDoc);
        await check(
          t,
          "panel docente: devuelve su grupo y estudiante",
          panelDoc.status === 200 &&
            (panelDoc.data?.grupos || []).some((g) => g.id === gid) &&
            (panelDoc.data?.estudiantes || []).some((e) => e.id === estId),
          `${panelDoc.status} ${panelDoc.data?.error || ""}`
        );

        const panelEst = await hit("GET", "/panel/estudiante", tokenEst);
        await check(
          t,
          "panel estudiante: devuelve grupo y docente",
          panelEst.status === 200 &&
            panelEst.data?.estudiante?.grupo?.id === gid &&
            panelEst.data?.estudiante?.docente?.nombre === "Docente Panel Test",
          `${panelEst.status} ${panelEst.data?.error || ""}`
        );

        const estNoDocente = await hit("GET", "/panel/docente", tokenEst);
        await check(t, "panel: estudiante no accede a panel docente -> 403", estNoDocente.status === 403, String(estNoDocente.status));
        const estNoNotas = await hit("GET", "/notas", tokenEst);
        await check(t, "panel: estudiante no accede a /notas -> 403", estNoNotas.status === 403, String(estNoNotas.status));

        // Captura de notas por el docente
        const nCreate = await hit("POST", "/notas", tokenDoc, {
          estudianteId: estId,
          periodo: "2026 - I",
          tipoPeriodo: "MENSUAL",
          unidad: "Unidad 1",
          descripcion: "Examen parcial",
          calificacion: 88,
          observaciones: "",
        });
        await check(
          t,
          "notas: docente registra nota para su estudiante -> 201",
          nCreate.status === 201 && nCreate.data?.nota?.escalaLetras === "B",
          `${nCreate.status} ${nCreate.data?.error || ""}`
        );
        const notaId = nCreate.data?.nota?.id;

        // No puede calificar a un estudiante que no está en sus grupos
        const todos = await hit("GET", "/estudiantes", token);
        const ajeno = (todos.data?.estudiantes || []).find((e) => e.id !== estId);
        if (ajeno) {
          const nAjena = await hit("POST", "/notas", tokenDoc, {
            estudianteId: ajeno.id,
            periodo: "2026 - I",
            tipoPeriodo: "MENSUAL",
            unidad: "Unidad 1",
            descripcion: "Examen",
            calificacion: 80,
          });
          await check(t, "notas: docente no califica estudiantes ajenos -> 403", nAjena.status === 403, String(nAjena.status));
        }

        if (notaId) {
          const nPut = await hit("PUT", `/notas/${notaId}`, tokenDoc, { calificacion: 92 });
          await check(
            t,
            "notas: docente edita su nota -> 200",
            nPut.status === 200 && nPut.data?.nota?.escalaLetras === "A",
            `${nPut.status} ${nPut.data?.error || ""}`
          );
        }

        const panelEst2 = await hit("GET", "/panel/estudiante", tokenEst);
        await check(
          t,
          "panel estudiante: refleja la nota y el promedio",
          panelEst2.data?.notas?.length === 1 &&
            panelEst2.data?.notas?.[0]?.calificacion === 92 &&
            panelEst2.data?.resumen?.promedio === 92,
          JSON.stringify(panelEst2.data?.resumen)
        );

        // Asistencia
        const asistGet = await hit("GET", `/asistencia?grupoId=${gid}&fecha=2026-12-30`, tokenDoc);
        await check(
          t,
          "asistencia: lista estudiantes del grupo",
          asistGet.status === 200 && (asistGet.data?.registros || []).length === 1,
          `${asistGet.status} ${asistGet.data?.error || ""}`
        );
        const asistPost = await hit("POST", "/asistencia", tokenDoc, {
          grupoId: gid,
          fecha: "2026-12-30",
          registros: [{ estudianteId: estId, estado: "AUSENTE", observacion: "Cita médica" }],
        });
        await check(t, "asistencia: guardar -> 201", asistPost.status === 201, `${asistPost.status} ${asistPost.data?.error || ""}`);
        const asistGet2 = await hit("GET", `/asistencia?grupoId=${gid}&fecha=2026-12-30`, tokenDoc);
        await check(
          t,
          "asistencia: refleja el estado guardado",
          asistGet2.data?.registros?.[0]?.estado === "AUSENTE" &&
            asistGet2.data?.registros?.[0]?.guardada === true
        );

        const panelEst3 = await hit("GET", "/panel/estudiante", tokenEst);
        await check(
          t,
          "panel estudiante: refleja asistencia y porcentaje",
          panelEst3.data?.asistencias?.length === 1 &&
            panelEst3.data?.asistencias?.[0]?.estado === "AUSENTE" &&
            panelEst3.data?.resumen?.asistenciaPorcentaje === 0
        );

        // Docente no puede registrar asistencia de un grupo ajeno
        const gruposAdmin = await hit("GET", "/grupos", token);
        const otroGrupo = (gruposAdmin.data?.grupos || []).find((g) => g.id !== gid);
        if (otroGrupo) {
          const asistAjena = await hit("POST", "/asistencia", tokenDoc, {
            grupoId: otroGrupo.id,
            fecha: "2026-12-30",
            registros: [{ estudianteId: estId, estado: "PRESENTE" }],
          });
          await check(t, "asistencia: grupo ajeno -> 403", asistAjena.status === 403, String(asistAjena.status));
        }

        if (notaId) {
          const nDel = await hit("DELETE", `/notas/${notaId}`, tokenDoc);
          await check(t, "notas: docente elimina su nota -> 204", nDel.status === 204, String(nDel.status));
        }

        // Limpieza
        const delEst = await hit("DELETE", `/estudiantes/${estId}`, token);
        await check(t, "panel: limpiar estudiante de prueba -> 204", delEst.status === 204, String(delEst.status));
        const delGrupo = await hit("DELETE", `/grupos/${gid}`, token);
        await check(t, "panel: limpiar grupo de prueba -> 204", delGrupo.status === 204, String(delGrupo.status));
      }

      if (docenteId) {
        const delDoc = await hit("DELETE", `/docentes/${docenteId}`, token);
        await check(t, "panel: limpiar docente de prueba -> 204", delDoc.status === 204, String(delDoc.status));
      }
    }

    // ---------- K. reportes nuevos (Lote 9) ----------
    {
      const docGrupos = await hit("GET", "/reportes/docentes-grupos", token);
      await check(
        t,
        "reportes: docentes-grupos responde con resumen",
        docGrupos.status === 200 &&
          Array.isArray(docGrupos.data?.docentes) &&
          typeof docGrupos.data?.resumen?.docentes === "number",
        `${docGrupos.status} ${docGrupos.data?.error || ""}`
      );
      const docGruposFiltrado = await hit("GET", "/reportes/docentes-grupos?nivel=BASICO&turno=MATUTINO", token);
      await check(
        t,
        "reportes: docentes-grupos acepta filtros de nivel y turno",
        docGruposFiltrado.status === 200 &&
          (docGruposFiltrado.data?.docentes || []).every((d) =>
            d.grupos.every((g) => g.nivel === "BASICO" && g.turno === "MATUTINO")
          ),
        `${docGruposFiltrado.status}`
      );

      const inv = await hit("GET", "/reportes/inventario-estudiantes", token);
      await check(
        t,
        "reportes: inventario de estudiantes",
        inv.status === 200 &&
          Array.isArray(inv.data?.estudiantes) &&
          typeof inv.data?.resumen?.total === "number" &&
          typeof inv.data?.resumen?.porNivel === "object",
        `${inv.status} ${inv.data?.error || ""}`
      );
      const invFiltrado = await hit("GET", "/reportes/inventario-estudiantes?nivel=AVANZADO&turno=VESPERTINO", token);
      await check(
        t,
        "reportes: inventario filtra por nivel y turno",
        invFiltrado.status === 200 &&
          (invFiltrado.data?.estudiantes || []).every(
            (e) => e.nivel === "AVANZADO" && e.turno === "VESPERTINO"
          ),
        `${invFiltrado.status}`
      );

      const hist = await hit("GET", "/reportes/historial-academico", token);
      await check(
        t,
        "reportes: historial académico",
        hist.status === 200 &&
          Array.isArray(hist.data?.estudiantes) &&
          typeof hist.data?.resumen?.estudiantes === "number",
        `${hist.status} ${hist.data?.error || ""}`
      );

      const deud = await hit("GET", "/reportes/deudores", token);
      await check(
        t,
        "reportes: deudores y pagos vencidos",
        deud.status === 200 &&
          Array.isArray(deud.data?.deudores) &&
          (deud.data?.deudores || []).every((p) => Number(p.saldo) >= 0) &&
          typeof deud.data?.resumen?.totalDeuda === "number",
        `${deud.status} ${deud.data?.error || ""}`
      );
      const deudVencidos = await hit("GET", "/reportes/deudores?vencidos=1", token);
      await check(
        t,
        "reportes: deudores filtra solo vencidos",
        deudVencidos.status === 200 &&
          (deudVencidos.data?.deudores || []).every((p) => p.vencido === true),
        `${deudVencidos.status}`
      );

      // Un estudiante no puede ver reportes administrativos.
      const sufijo = Date.now().toString(36);
      const emailEst = `estudiante-reportes-${sufijo}@elc.edu.ni`;
      const eCreate = await hit("POST", "/estudiantes", token, {
        nombre: "Estudiante Reportes Test",
        fechaNacimiento: "2010-05-10",
        genero: "M",
        direccion: "Managua",
        nivel: "BASICO",
        turno: "MATUTINO",
        tutorNombre: "Tutor Reportes",
        tutorParentesco: "Padre",
        tutorTelefono: "88888888",
      });
      const estId = eCreate.data?.estudiante?.id;
      if (estId) {
        const uEst = await hit("POST", "/usuarios", token, {
          nombre: "Estudiante Reportes Test",
          email: emailEst,
          password: "Estudiante123*",
          role: "ESTUDIANTE",
          estudianteId: estId,
        });
        if (uEst.status === 201) {
          const loginEst = await hit("POST", "/auth/login", null, {
            email: emailEst,
            password: "Estudiante123*",
          });
          const tokenEst = loginEst.data?.token;
          if (tokenEst) {
            const estReportes = await hit("GET", "/reportes/inventario-estudiantes", tokenEst);
            await check(t, "reportes: estudiante no accede -> 403", estReportes.status === 403, String(estReportes.status));
            const estDeudores = await hit("GET", "/reportes/deudores", tokenEst);
            await check(t, "reportes: estudiante no accede a deudores -> 403", estDeudores.status === 403, String(estDeudores.status));
          }
        }
        const delEst = await hit("DELETE", `/estudiantes/${estId}`, token);
        await check(t, "reportes: limpiar estudiante de prueba -> 204", delEst.status === 204, String(delEst.status));
      }
    }

    // ---------- L. dashboard ampliado (Lote 10) ----------
    {
      const resumen = await hit("GET", "/dashboard/summary", token);
      const d = resumen.data;
      await check(
        t,
        "dashboard: resumen incluye stats, gráficas y alertas",
        resumen.status === 200 &&
          typeof d?.stats?.ingresosMes === "number" &&
          typeof d?.stats?.ingresosMesAnterior === "number" &&
          Array.isArray(d?.graficas?.ingresosPorMes) &&
          d.graficas.ingresosPorMes.length === 6 &&
          typeof d?.graficas?.estudiantesPorNivel === "object" &&
          typeof d?.graficas?.pagosPorEstado === "object" &&
          typeof d?.alertas?.pagosVencidos === "number" &&
          typeof d?.alertas?.pagosPorVencer === "number" &&
          typeof d?.alertas?.estudiantesSinGrupo === "number" &&
          typeof d?.alertas?.docentesSinGrupos === "number",
        `${resumen.status} ${JSON.stringify(d?.graficas || {})}`
      );
      const meses = (d?.graficas?.ingresosPorMes || []).map((m) => m.mes);
      await check(
        t,
        "dashboard: serie de ingresos de 6 meses consecutivos",
        meses.length === 6 && meses.every((m) => /^\d{4}-\d{2}$/.test(m)) && meses[5] === meses.slice().sort()[5],
        meses.join(",")
      );
      await check(
        t,
        "dashboard: alertas con montos numéricos",
        typeof d?.alertas?.montoVencido === "number" && d.alertas.montoVencido >= 0,
        String(d?.alertas?.montoVencido)
      );
    }

    // ---------- M. libros y ventas de libros (Lote 12) ----------
    let libroVisibleTitulo = null;
    let libroTituloEditado = null;
    {
      const sufijo = Date.now().toString(36);
      const tituloOriginal = `Libro Test ${sufijo}`;
      const tituloEditado = `${tituloOriginal} editado`;
      libroTituloEditado = tituloEditado;
      const archivoBase = {
        archivoNombre: "libro-test.pdf",
        archivoUrl: "https://example.com/libro-test.pdf",
        archivoTipo: "application/pdf",
        archivoTamano: 1024,
      };

      const sinAuth = await hit("POST", "/libros", null, {
        titulo: tituloOriginal,
        ...archivoBase,
      });
      await check(t, "libros: crear sin sesion -> 401", sinAuth.status === 401, String(sinAuth.status));

      const formatoInvalido = await hit("POST", "/libros", token, {
        titulo: "Archivo invalido",
        archivoNombre: "malware.exe",
        archivoUrl: "https://example.com/malware.exe",
        archivoTipo: "application/x-msdownload",
        archivoTamano: 1024,
      });
      await check(
        t,
        "libros: formato no permitido -> 400",
        formatoInvalido.status === 400,
        String(formatoInvalido.status)
      );

      const muyGrande = await hit("POST", "/libros", token, {
        titulo: "Archivo gigante",
        ...archivoBase,
        archivoTamano: 50 * 1024 * 1024 + 1,
      });
      await check(
        t,
        "libros: archivo mayor a 50 MB -> 400",
        muyGrande.status === 400,
        String(muyGrande.status)
      );

      const crear = await hit("POST", "/libros", token, {
        titulo: tituloOriginal,
        autor: "Autor Test",
        descripcion: "Libro de prueba",
        ...archivoBase,
      });
      const libroId = crear.data?.libro?.id;
      await check(
        t,
        "libros: crear PDF -> 201 con formato detectado",
        crear.status === 201 && crear.data?.libro?.formato === "PDF" && !!libroId,
        `${crear.status} ${crear.data?.error || ""}`
      );

      if (libroId) {
        const publico = await hit("GET", "/libros");
        const listaPublica = publico.data?.libros || [];
        await check(
          t,
          "libros: listado publico incluye el libro sin exponer la URL del archivo",
          publico.status === 200 &&
            listaPublica.some((l) => l.id === libroId && l.titulo === tituloOriginal) &&
            listaPublica.every((l) => !("archivoUrl" in l)),
          `${publico.status}`
        );

        const sinToken = await hit("GET", `/libros/${libroId}/descarga`);
        await check(
          t,
          "libros: descarga sin sesion -> 401",
          sinToken.status === 401,
          String(sinToken.status)
        );
        const conToken = await hit("GET", `/libros/${libroId}/descarga`, token);
        await check(
          t,
          "libros: descarga con sesion -> 200 con URL del archivo",
          conToken.status === 200 &&
            conToken.data?.url === archivoBase.archivoUrl &&
            conToken.data?.nombre === archivoBase.archivoNombre,
          `${conToken.status} ${conToken.data?.error || ""}`
        );

        const editar = await hit("PUT", `/libros/${libroId}`, token, {
          titulo: tituloEditado,
          autor: "Autor Editado",
        });
        await check(
          t,
          "libros: editar metadatos -> 200",
          editar.status === 200 &&
            editar.data?.libro?.titulo === tituloEditado &&
            editar.data?.libro?.autor === "Autor Editado",
          `${editar.status} ${editar.data?.error || ""}`
        );

        const pagoSinLibro = await hit("POST", "/pagos", token, {
          estudianteId: eid,
          tipoPago: "LIBRO",
          concepto: "Venta sin libro",
          monto: 400,
          montoPagado: 400,
          saldo: 0,
          estadoPago: "PAGADO",
          metodoPago: "EFECTIVO",
          fechaPago: "2026-12-30",
          fechaVencimiento: "2026-12-30",
        });
        await check(
          t,
          "libros: pago LIBRO sin libroId -> 400",
          pagoSinLibro.status === 400,
          String(pagoSinLibro.status)
        );
        const pagoLibroInexistente = await hit("POST", "/pagos", token, {
          estudianteId: eid,
          tipoPago: "LIBRO",
          libroId: "libro-inexistente",
          concepto: "Venta inexistente",
          monto: 400,
          montoPagado: 400,
          saldo: 0,
          estadoPago: "PAGADO",
          metodoPago: "EFECTIVO",
          fechaPago: "2026-12-30",
          fechaVencimiento: "2026-12-30",
        });
        await check(
          t,
          "libros: pago LIBRO con libro inexistente -> 400",
          pagoLibroInexistente.status === 400,
          String(pagoLibroInexistente.status)
        );

        const pagoLibro = await hit("POST", "/pagos", token, {
          estudianteId: eid,
          tipoPago: "LIBRO",
          libroId,
          concepto: `Venta de libro: ${tituloEditado}`,
          mes: 12,
          anio: 2028,
          monto: 450,
          montoPagado: 450,
          saldo: 0,
          estadoPago: "PAGADO",
          metodoPago: "EFECTIVO",
          fechaPago: "2026-12-30T12:00:00.000Z",
          fechaVencimiento: "2026-12-30",
        });
        const pagoId = pagoLibro.data?.pago?.id;
        if (pagoId) createdIds.push(pagoId);
        await check(
          t,
          "libros: pago LIBRO vinculado al libro -> 201",
          pagoLibro.status === 201 &&
            pagoLibro.data?.pago?.tipoPago === "LIBRO" &&
            pagoLibro.data?.pago?.libroId === libroId &&
            pagoLibro.data?.pago?.libro?.id === libroId &&
            pagoLibro.data?.pago?.mes === null,
          `${pagoLibro.status} ${pagoLibro.data?.error || ""}`
        );

        const reporte = await hit("GET", "/reportes/ventas-libros", token);
        await check(
          t,
          "libros: reporte de ventas incluye la venta y su resumen",
          reporte.status === 200 &&
            (reporte.data?.ventas || []).some(
              (v) => v.id === pagoId && v.libro?.id === libroId && v.monto === 450
            ) &&
            typeof reporte.data?.resumen?.total === "number",
          `${reporte.status} ${reporte.data?.error || ""}`
        );
        const reporteFiltrado = await hit(
          "GET",
          `/reportes/ventas-libros?libroId=${libroId}&formato=PDF&estado=PAGADO&desde=2026-12-30&hasta=2026-12-30&buscar=${encodeURIComponent("Libro Test")}`,
          token
        );
        await check(
          t,
          "libros: reporte filtra por libro, formato, estado, fecha y texto",
          reporteFiltrado.status === 200 &&
            (reporteFiltrado.data?.ventas || []).length >= 1 &&
            (reporteFiltrado.data?.ventas || []).every(
              (v) => v.libro?.id === libroId && v.libro?.formato === "PDF" && v.estadoPago === "PAGADO"
            ),
          `${reporteFiltrado.status}`
        );
        const reporteOtroFormato = await hit(
          "GET",
          `/reportes/ventas-libros?libroId=${libroId}&formato=WORD`,
          token
        );
        await check(
          t,
          "libros: reporte filtra por formato sin coincidencias",
          reporteOtroFormato.status === 200 &&
            (reporteOtroFormato.data?.ventas || []).length === 0,
          `${reporteOtroFormato.status}`
        );

        // Soft delete: con pagos asociados solo se desactiva.
        const delConPagos = await hit("DELETE", `/libros/${libroId}`, token);
        await check(
          t,
          "libros: eliminar con pagos -> 204 (soft delete)",
          delConPagos.status === 204,
          String(delConPagos.status)
        );
        const listaTrasSoft = await hit("GET", "/libros");
        await check(
          t,
          "libros: el libro desactivado ya no aparece en el listado publico",
          !(listaTrasSoft.data?.libros || []).some((l) => l.id === libroId)
        );
        const descargaDesactivado = await hit("GET", `/libros/${libroId}/descarga`, token);
        await check(
          t,
          "libros: descarga de libro desactivado -> 404",
          descargaDesactivado.status === 404,
          String(descargaDesactivado.status)
        );
        const reporteTrasSoft = await hit("GET", `/reportes/ventas-libros?libroId=${libroId}`, token);
        await check(
          t,
          "libros: la venta se conserva en el reporte tras el soft delete",
          reporteTrasSoft.status === 200 &&
            (reporteTrasSoft.data?.ventas || []).some(
              (v) => v.id === pagoId && v.libro?.titulo === tituloEditado
            ),
          `${reporteTrasSoft.status}`
        );
      }

      // Libro sin pagos: se elimina fisicamente.
      const crearSinPagos = await hit("POST", "/libros", token, {
        titulo: `Libro Sin Pagos ${sufijo}`,
        ...archivoBase,
      });
      const idSinPagos = crearSinPagos.data?.libro?.id;
      if (idSinPagos) {
        const delSinPagos = await hit("DELETE", `/libros/${idSinPagos}`, token);
        await check(
          t,
          "libros: eliminar sin pagos -> 204",
          delSinPagos.status === 204,
          String(delSinPagos.status)
        );
        const descargaBorrado = await hit("GET", `/libros/${idSinPagos}/descarga`, token);
        await check(
          t,
          "libros: descarga de libro eliminado -> 404",
          descargaBorrado.status === 404,
          String(descargaBorrado.status)
        );
      }

      // Libro activo para las vistas E2E (se elimina al final de la suite).
      libroVisibleTitulo = `Libro Visible ${sufijo}`;
      const crearVisible = await hit("POST", "/libros", token, {
        titulo: libroVisibleTitulo,
        autor: "Docente ELC",
        ...archivoBase,
      });
      await check(
        t,
        "libros: crear libro visible para E2E -> 201",
        crearVisible.status === 201 && !!crearVisible.data?.libro?.id,
        `${crearVisible.status} ${crearVisible.data?.error || ""}`
      );
      if (crearVisible.data?.libro?.id) cleanupLibros.push(crearVisible.data.libro.id);

      // Un estudiante no puede gestionar libros ni ver el reporte de ventas.
      const emailEstLibros = `estudiante-libros-${sufijo}@elc.edu.ni`;
      const eCreate = await hit("POST", "/estudiantes", token, {
        nombre: "Estudiante Libros Test",
        fechaNacimiento: "2010-05-10",
        genero: "M",
        direccion: "Managua",
        nivel: "BASICO",
        turno: "MATUTINO",
        tutorNombre: "Tutor Libros",
        tutorParentesco: "Padre",
        tutorTelefono: "88888888",
      });
      const estId = eCreate.data?.estudiante?.id;
      if (estId) {
        const uEst = await hit("POST", "/usuarios", token, {
          nombre: "Estudiante Libros Test",
          email: emailEstLibros,
          password: "Estudiante123*",
          role: "ESTUDIANTE",
          estudianteId: estId,
        });
        const uidEst = uEst.data?.usuario?.id;
        if (uidEst) {
          const loginEst = await hit("POST", "/auth/login", null, {
            email: emailEstLibros,
            password: "Estudiante123*",
          });
          const tokenEst = loginEst.data?.token;
          if (tokenEst) {
            const estCrearLibro = await hit("POST", "/libros", tokenEst, {
              titulo: "No permitido",
              ...archivoBase,
            });
            await check(
              t,
              "libros: estudiante no puede crear libros -> 403",
              estCrearLibro.status === 403,
              String(estCrearLibro.status)
            );
            const estVentas = await hit("GET", "/reportes/ventas-libros", tokenEst);
            await check(
              t,
              "libros: estudiante no accede a reporte de ventas -> 403",
              estVentas.status === 403,
              String(estVentas.status)
            );
            const estDescarga = await hit(
              "GET",
              `/libros/${cleanupLibros[0] ?? "x"}/descarga`,
              tokenEst
            );
            await check(
              t,
              "libros: estudiante autenticado puede descargar -> 200",
              estDescarga.status === 200 && typeof estDescarga.data?.url === "string",
              `${estDescarga.status} ${estDescarga.data?.error || ""}`
            );
          }
          const delUser = await hit("DELETE", `/usuarios/${uidEst}`, token);
          await check(t, "libros: limpiar usuario de prueba -> 204", delUser.status === 204, String(delUser.status));
        }
        const delEst = await hit("DELETE", `/estudiantes/${estId}`, token);
        await check(t, "libros: limpiar estudiante de prueba -> 204", delEst.status === 204, String(delEst.status));
      }
    }

    // ---------- L. alcance del docente: grupos, estudiantes y pagos (Lote 13) ----------
    {
      const sufijo = Date.now().toString(36);
      const emailDoc = `docente-alcance-${sufijo}@elc.edu.ni`;
      const dCreate = await hit("POST", "/docentes", token, {
        nombre: "Docente Alcance Test",
        correoElectronico: emailDoc,
      });
      const docenteId = dCreate.data?.docente?.id;
      const uDoc = await hit("POST", "/usuarios", token, {
        nombre: "Docente Alcance Test",
        email: emailDoc,
        password: "Docente123*",
        role: "DOCENTE",
      });
      const uidDoc = uDoc.data?.usuario?.id;
      const gCreate = await hit("POST", "/grupos", token, {
        nombre: `Grupo Alcance ${sufijo}`,
        nivel: "BASICO",
        turno: "SABATINO",
      });
      const gid = gCreate.data?.grupo?.id;
      if (gid && docenteId) {
        await hit("POST", `/grupos/${gid}/assign-teacher`, token, { docenteId });
      }
      const ePropio = await hit("POST", "/estudiantes", token, {
        nombre: "Estudiante Propio Alcance",
        fechaNacimiento: "2010-05-10",
        genero: "M",
        direccion: "Managua",
        nivel: "BASICO",
        turno: "SABATINO",
        tutorNombre: "Tutor Propio",
        tutorParentesco: "Padre",
        tutorTelefono: "88888888",
        grupoId: gid,
      });
      const estPropio = ePropio.data?.estudiante?.id;
      const eAjeno = await hit("POST", "/estudiantes", token, {
        nombre: "Estudiante Ajeno Alcance",
        fechaNacimiento: "2010-05-10",
        genero: "F",
        direccion: "Managua",
        nivel: "BASICO",
        turno: "SABATINO",
        tutorNombre: "Tutor Ajeno",
        tutorParentesco: "Madre",
        tutorTelefono: "77777777",
      });
      const estAjeno = eAjeno.data?.estudiante?.id;
      const loginDoc = await hit("POST", "/auth/login", null, {
        email: emailDoc,
        password: "Docente123*",
      });
      const tokenDoc = loginDoc.data?.token;
      await check(
        t,
        "alcance: login docente de prueba",
        loginDoc.status === 200 && !!tokenDoc,
        String(loginDoc.status)
      );

      let pagoPropioId = null;
      let pagoAjenoId = null;
      try {
        if (tokenDoc && gid && estPropio && estAjeno) {
          const gr = await hit("GET", "/grupos", tokenDoc);
          const gruposDoc = gr.data?.grupos || [];
          await check(
            t,
            "alcance: docente solo ve sus grupos",
            gr.status === 200 &&
              gruposDoc.some((g) => g.id === gid) &&
              gruposDoc.every((g) => g.docente?.id === docenteId),
            `${gr.status} n=${gruposDoc.length}`
          );

          const es = await hit("GET", "/estudiantes", tokenDoc);
          const estDoc = es.data?.estudiantes || [];
          await check(
            t,
            "alcance: docente solo ve estudiantes de sus grupos",
            es.status === 200 &&
              estDoc.some((e) => e.id === estPropio) &&
              !estDoc.some((e) => e.id === estAjeno),
            `${es.status} n=${estDoc.length}`
          );

          const esAjeno = await hit("GET", `/estudiantes/${estAjeno}`, tokenDoc);
          await check(
            t,
            "alcance: docente no ve estudiante ajeno -> 403",
            esAjeno.status === 403,
            String(esAjeno.status)
          );

          const pagoBody = (estudianteId) => ({
            estudianteId,
            tipoPago: "MENSUAL",
            concepto: "Alcance mensual",
            mes: 5,
            anio: 2029,
            monto: 500,
            montoPagado: 500,
            saldo: 0,
            estadoPago: "PAGADO",
            metodoPago: "EFECTIVO",
            fechaPago: "2029-05-05T12:00:00.000Z",
            fechaVencimiento: "2029-05-31",
          });

          const pPropio = await hit("POST", "/pagos", tokenDoc, pagoBody(estPropio));
          pagoPropioId = pPropio.data?.pago?.id ?? null;
          if (pagoPropioId) createdIds.push(pagoPropioId);
          await check(
            t,
            "alcance: docente registra pago de estudiante propio -> 201",
            pPropio.status === 201 && !!pagoPropioId,
            `${pPropio.status} ${pPropio.data?.error || ""}`
          );

          const pAjeno = await hit("POST", "/pagos", tokenDoc, pagoBody(estAjeno));
          await check(
            t,
            "alcance: docente no registra pago de estudiante ajeno -> 403",
            pAjeno.status === 403,
            String(pAjeno.status)
          );

          const pAdminAjeno = await hit("POST", "/pagos", token, pagoBody(estAjeno));
          pagoAjenoId = pAdminAjeno.data?.pago?.id ?? null;
          if (pagoAjenoId) createdIds.push(pagoAjenoId);

          const pl = await hit("GET", "/pagos", tokenDoc);
          const pagosDoc = pl.data?.pagos || [];
          await check(
            t,
            "alcance: docente solo lista pagos de sus estudiantes",
            pl.status === 200 &&
              pagosDoc.some((p) => p.id === pagoPropioId) &&
              !pagosDoc.some((p) => p.estudianteId === estAjeno),
            `${pl.status} n=${pagosDoc.length}`
          );

          if (pagoAjenoId) {
            const pGetAjeno = await hit("GET", `/pagos/${pagoAjenoId}`, tokenDoc);
            await check(
              t,
              "alcance: docente no ve pago de estudiante ajeno -> 403",
              pGetAjeno.status === 403,
              String(pGetAjeno.status)
            );
          }

          const verificarAjeno = await hit(
            "GET",
            `/pagos/verificar?estudianteId=${estAjeno}&mes=5&anio=2029`,
            tokenDoc
          );
          await check(
            t,
            "alcance: docente no verifica pagos de estudiante ajeno -> 403",
            verificarAjeno.status === 403,
            String(verificarAjeno.status)
          );

          if (pagoPropioId) {
            const pPut = await hit("PUT", `/pagos/${pagoPropioId}`, tokenDoc, {
              observaciones: "Editado por docente",
            });
            await check(
              t,
              "alcance: docente edita pago de su estudiante -> 200",
              pPut.status === 200,
              `${pPut.status} ${pPut.data?.error || ""}`
            );
            const pDel = await hit("DELETE", `/pagos/${pagoPropioId}`, tokenDoc);
            await check(
              t,
              "alcance: docente no elimina pagos -> 403",
              pDel.status === 403,
              String(pDel.status)
            );
          }

          for (const ruta of ["/reportes/deudores", "/reportes/ventas-libros"]) {
            const r = await hit("GET", ruta, tokenDoc);
            await check(
              t,
              `alcance: docente no accede a ${ruta} -> 403`,
              r.status === 403,
              String(r.status)
            );
          }

          for (const ruta of [
            "/reportes/docente/pagos",
            "/reportes/docente/notas",
            "/reportes/docente/asistencia",
            "/reportes/docente/listas",
          ]) {
            const r = await hit("GET", ruta, tokenDoc);
            const rAdmin = await hit("GET", ruta, token);
            await check(
              t,
              `alcance: ${ruta} responde para docente y admin`,
              r.status === 200 && typeof r.data?.resumen === "object" && rAdmin.status === 200,
              `${r.status}/${rAdmin.status}`
            );
          }
          const repPagos = await hit("GET", "/reportes/docente/pagos", tokenDoc);
          const pagosRep = repPagos.data?.pagos || [];
          await check(
            t,
            "alcance: reporte de pagos del docente solo trae sus estudiantes",
            pagosRep.some((p) => p.estudiante.id === estPropio) &&
              !pagosRep.some((p) => p.estudiante.id === estAjeno),
            `n=${pagosRep.length}`
          );
          const repListas = await hit("GET", "/reportes/docente/listas", tokenDoc);
          const gruposRep = repListas.data?.grupos || [];
          await check(
            t,
            "alcance: listas del docente solo traen sus grupos",
            gruposRep.length > 0 &&
              gruposRep.every((g) => g.id === gid) &&
              (gruposRep[0]?.estudiantes || []).some((e) => e.id === estPropio),
            `n=${gruposRep.length}`
          );
        }
      } finally {
        if (pagoPropioId) await hit("DELETE", `/pagos/${pagoPropioId}`, token);
        if (pagoAjenoId) await hit("DELETE", `/pagos/${pagoAjenoId}`, token);
        if (estPropio) await hit("DELETE", `/estudiantes/${estPropio}`, token);
        if (estAjeno) await hit("DELETE", `/estudiantes/${estAjeno}`, token);
        if (gid) await hit("DELETE", `/grupos/${gid}`, token);
        if (uidDoc) await hit("DELETE", `/usuarios/${uidDoc}`, token);
        if (docenteId) await hit("DELETE", `/docentes/${docenteId}`, token);
      }
    }

    // ---------- invariantes generales ----------
    const all = await hit("GET", "/pagos", token);
    const over = (all.data?.pagos || []).filter(
      (p) => Number(p.montoPagado) > Number(p.monto) + 0.001
    );
    await check(t, "ningun pago con pagado > monto", over.length === 0, `${over.length} violaciones`);

    // ================= Frontend =================
    await t.test("E2E del panel", { skip: skipE2E }, async (t2) => {
      const uploadNoAuth = await fetch(`${FRONT}/api/blob/handle-upload`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "blob.generate-client-token",
          payload: {
            pathname: "elc/libros/test.pdf",
            clientPayload: JSON.stringify({ kind: "libro" }),
            multipart: false,
          },
        }),
      });
      await check(
        t2,
        "blob: handle-upload sin sesion -> 401",
        uploadNoAuth.status === 401,
        String(uploadNoAuth.status)
      );

      const browser = await chromium.launch();
      try {
        const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
        const page = await ctx.newPage();
        const errors = [];
        page.on("pageerror", (e) => errors.push(String(e)));

        await page.goto(`${FRONT}/login`, { waitUntil: "domcontentloaded" });
        // Dejar hidratar: en la primera compilación de la ruta en dev, hacer
        // click antes de tiempo dispara un submit nativo sin sesión.
        await page.waitForLoadState("networkidle").catch(() => {});

        // ---- modo oscuro (Lote 11): toggle, persistencia y vuelta a claro ----
        const themeBtn = page.locator("[data-theme-toggle]").first();
        await check(t2, "tema: botón de modo oscuro visible en login", (await themeBtn.count()) > 0);
        await themeBtn.click();
        await page.waitForTimeout(200);
        const darkTrasClick = await page.evaluate(() => ({
          dark: document.documentElement.classList.contains("dark"),
          stored: localStorage.getItem("elc-theme"),
        }));
        await check(
          t2,
          "tema: click activa dark y guarda preferencia",
          darkTrasClick.dark && darkTrasClick.stored === "dark",
          JSON.stringify(darkTrasClick)
        );
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.waitForLoadState("networkidle").catch(() => {});
        const darkTrasRecarga = await page.evaluate(() =>
          document.documentElement.classList.contains("dark")
        );
        await check(t2, "tema: persiste tras recargar", darkTrasRecarga);
        await page.locator("[data-theme-toggle]").first().click();
        await page.waitForTimeout(200);
        const claroTrasClick = await page.evaluate(() => ({
          dark: document.documentElement.classList.contains("dark"),
          stored: localStorage.getItem("elc-theme"),
        }));
        await check(
          t2,
          "tema: segundo click vuelve a claro",
          !claroTrasClick.dark && claroTrasClick.stored === "light",
          JSON.stringify(claroTrasClick)
        );

        await page.fill('input[type="email"]', "admin@elc.edu.ni");
        await page.fill('input[type="password"]', "Admin123*");
        await page.click('button[type="submit"]');
        const okLogin = await page
          .waitForURL("**/dashboard", { timeout: 15000 })
          .then(() => true)
          .catch(() => false);
        await check(t2, "frontend: login → /dashboard", okLogin, page.url());

        // ---- dashboard: toggle de tema también en el panel ----
        const headerThemeBtn = page.locator("[data-theme-toggle]").first();
        await check(t2, "tema: botón visible en el panel", (await headerThemeBtn.count()) > 0);
        await headerThemeBtn.click();
        await page.waitForTimeout(250);
        const panelDark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
        await check(t2, "tema: toggle activa dark en el panel", panelDark);
        await page.locator("[data-theme-toggle]").first().click();
        await page.waitForTimeout(250);
        const panelLight = await page.evaluate(() => !document.documentElement.classList.contains("dark"));
        await check(t2, "tema: toggle vuelve a claro en el panel", panelLight);

        // ---- dashboard: alertas, gráficas SVG y métricas ----
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(1000);
        const dashAlertas = await page.getByRole("heading", { name: "Alertas" }).count();
        const dashSvgs = await page.locator('main svg[role="img"]').count();
        const dashIngresos = await page.getByText("Ingresos últimos 6 meses").count();
        const dashNiveles = await page.getByText("Estudiantes por nivel").count();
        const dashEstados = await page.getByText("Pagos por estado").count();
        await check(
          t2,
          "dashboard: sección de alertas, 2 gráficas SVG y desglose de pagos",
          dashAlertas > 0 && dashSvgs >= 2 && dashIngresos > 0 && dashNiveles > 0 && dashEstados > 0,
          `alertas=${dashAlertas} svgs=${dashSvgs} ingresos=${dashIngresos} niveles=${dashNiveles} estados=${dashEstados}`
        );

        // ---- grupos: el admin ve el boton de crear y las tarjetas con nombre ----
        await page.goto(`${FRONT}/grupos`, { waitUntil: "domcontentloaded" });
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(1000);
        await check(
          t2,
          "grupos: boton Nuevo grupo visible",
          (await page.getByRole("button", { name: "Nuevo grupo" }).count()) > 0
        );
        await check(
          t2,
          "grupos: tarjetas con nombre",
          (await page.locator("main h2").count()) > 0
        );

        // ---- sidebar: Usuarios presente, Carrusel fuera ----
        const sidebarText = await page.locator("aside, nav").first().innerText().catch(() => "");
        await check(t2, "sidebar: enlace Usuarios", /Usuarios/i.test(sidebarText));
        await check(t2, "sidebar: enlace Libros", /Libros/i.test(sidebarText));
        await check(t2, "sidebar: Carrusel eliminado", !/Carrusel/i.test(sidebarText));

        // ---- sidebar (Lote 14): secciones, etiquetas y claridad ----
        await check(
          t2,
          "sidebar: secciones agrupadas",
          /académico/i.test(sidebarText) &&
            /contenido/i.test(sidebarText) &&
            /finanzas/i.test(sidebarText) &&
            /sistema/i.test(sidebarText),
          sidebarText.slice(0, 160)
        );
        await check(
          t2,
          "sidebar: Comentarios renombrado a Mensajes",
          /Mensajes/i.test(sidebarText) && !/Comentarios/i.test(sidebarText),
          sidebarText.slice(0, 160)
        );
        await check(t2, "sidebar: sin bloque Control central", !/Control central/i.test(sidebarText));
        const activeLink = await page
          .locator('aside nav a[aria-current="page"]')
          .getAttribute("href")
          .catch(() => null);
        await check(
          t2,
          "sidebar: enlace activo con barra de acento y aria-current",
          activeLink === "/grupos" &&
            (await page.locator('aside nav a[aria-current="page"] span.bg-\\[\\#F4C430\\]').count()) > 0,
          String(activeLink)
        );
        const userCard = await page.locator("aside").innerText();
        await check(
          t2,
          "sidebar: tarjeta de usuario al pie reemplaza Control central",
          /Administrador/.test(userCard.split("\n").slice(-4).join(" ")),
          userCard.slice(-120)
        );

        // ---- sidebar (Lote 14): scroll propio en viewport corto ----
        await page.setViewportSize({ width: 1440, height: 640 });
        await page.waitForTimeout(250);
        const scrollInfo = await page.evaluate(() => {
          const sc = document.querySelector("aside .elc-sidebar-scroll");
          if (!sc) return null;
          const overflowY = getComputedStyle(sc).overflowY;
          sc.scrollTop = sc.scrollHeight;
          const links = [...sc.querySelectorAll("nav a")];
          const last = links[links.length - 1];
          return {
            overflowY,
            canScroll: sc.scrollHeight > sc.clientHeight,
            scrolled: sc.scrollTop > 0,
            lastBottom: last ? Math.round(last.getBoundingClientRect().bottom) : null,
            asideBottom: Math.round(document.querySelector("aside").getBoundingClientRect().bottom),
          };
        });
        await check(
          t2,
          "sidebar 1440x640: scroll propio alcanza el último enlace",
          !!scrollInfo &&
            scrollInfo.overflowY === "auto" &&
            scrollInfo.canScroll &&
            scrollInfo.scrolled &&
            scrollInfo.lastBottom <= scrollInfo.asideBottom,
          JSON.stringify(scrollInfo)
        );

        // ---- sidebar (Lote 14): colapso persiste y ajusta el margen ----
        await page.click('aside button[aria-label="Colapsar sidebar"]');
        await page.waitForTimeout(450);
        const collapsedInfo = await page.evaluate(() => {
          const a = document.querySelector("aside");
          const main = a.nextElementSibling;
          return {
            width: Math.round(a.getBoundingClientRect().width),
            marginLeft: getComputedStyle(main).marginLeft,
            stored: localStorage.getItem("elc-sidebar-collapsed"),
          };
        });
        await check(
          t2,
          "sidebar: colapsar persiste y ajusta el margen del contenido",
          collapsedInfo.width === 80 && collapsedInfo.marginLeft === "80px" && collapsedInfo.stored === "1",
          JSON.stringify(collapsedInfo)
        );
        await page.click('aside button[aria-label="Expandir sidebar"]');
        await page.waitForTimeout(450);
        await page.setViewportSize({ width: 1366, height: 900 });
        await page.waitForTimeout(250);

        await page.goto(`${FRONT}/usuarios`, { waitUntil: "domcontentloaded" });
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(800);
        await check(
          t2,
          "usuarios: boton Nuevo usuario visible",
          (await page.getByRole("button", { name: "Nuevo usuario" }).count()) > 0
        );
        await check(
          t2,
          "usuarios: tabla de cuentas",
          (await page.locator("table tbody tr").count()) > 0
        );

        // ---- reportes: indice y nuevas vistas imprimibles/CSV ----
        await page.goto(`${FRONT}/reportes`, { waitUntil: "domcontentloaded" });
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(500);
        const reportesLinks = await page.locator("main a").count();
        await check(t2, "reportes: indice lista los 10 reportes", reportesLinks >= 10, `${reportesLinks} enlaces`);
        for (const ruta of [
          "/reportes/docentes-grupos",
          "/reportes/inventario",
          "/reportes/historial-academico",
          "/reportes/deudores",
          "/reportes/ventas-libros",
        ]) {
          await page.goto(`${FRONT}${ruta}`, { waitUntil: "domcontentloaded" });
          await page.waitForLoadState("networkidle").catch(() => {});
          await page.waitForTimeout(700);
          const h1 = await page.locator("h1").first().innerText().catch(() => "");
          const csvBtn = await page.getByRole("button", { name: /Exportar CSV/i }).count();
          const printBtn = await page.getByRole("button", { name: /Imprimir/i }).count();
          await check(
            t2,
            `reportes: ${ruta} renderiza con CSV e impresión`,
            h1.length > 0 && csvBtn > 0 && printBtn > 0,
            `h1="${h1}" csv=${csvBtn} print=${printBtn}`
          );
        }
        const reportesError = errors.find((e) => !/favicon/i.test(e));
        await check(t2, "reportes: sin errores JS", !reportesError, reportesError || "");

        // ---- ventas de libros: muestra la venta de prueba y sus filtros ----
        await page.goto(`${FRONT}/reportes/ventas-libros`, { waitUntil: "domcontentloaded" });
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(800);
        const ventasBody = await page.locator("main").innerText();
        await check(
          t2,
          "reportes: ventas de libros muestra la venta registrada",
          !!libroTituloEditado && ventasBody.includes(libroTituloEditado),
          `titulo="${libroTituloEditado}"`
        );
        await check(
          t2,
          "reportes: ventas de libros tiene filtro por libro y formato",
          (await page.locator('label:has-text("Libro") select').count()) > 0 &&
            (await page.locator('label:has-text("Formato") select').count()) > 0 &&
            (await page.locator('label:has-text("Estado") select').count()) > 0
        );

        // ---- libros: administracion desde el panel ----
        await page.goto(`${FRONT}/libros`, { waitUntil: "domcontentloaded" });
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(800);
        const librosH1 = await page.locator("h1").first().innerText().catch(() => "");
        const librosBody = await page.locator("main").innerText();
        await check(t2, "libros: página de administración visible", /libros/i.test(librosH1), librosH1);
        await check(
          t2,
          "libros: botón Agregar libro visible",
          (await page.getByRole("button", { name: /Agregar libro/i }).count()) > 0
        );
        await check(
          t2,
          "libros: listado muestra el libro de prueba",
          !!libroVisibleTitulo && librosBody.includes(libroVisibleTitulo),
          `titulo="${libroVisibleTitulo}"`
        );
        await page.getByRole("button", { name: /Agregar libro/i }).click();
        await page.waitForTimeout(300);
        const modalLibro = await page.getByRole("dialog").innerText().catch(() => "");
        await check(
          t2,
          "libros: modal de subida con campos y aviso de 50 MB",
          /Titulo/i.test(modalLibro) &&
            /Archivo/i.test(modalLibro) &&
            /50 MB/i.test(modalLibro),
          modalLibro.slice(0, 120)
        );
        await page.keyboard.press("Escape");
        await page.waitForTimeout(200);

        // ---- landing: biblioteca digital con libros activos ----
        // Stub de testimonios solo para el GET: la BD local puede no tener
        // testimonios publicados y aqui se verifica que Folder y CardSwap
        // (Lote 14) siguen el tema claro/oscuro del sitio.
        const fakeTestimonios = Array.from({ length: 4 }, (_, i) => ({
          id: `e2e-testimonio-${i}`,
          nombre: `Estudiante E2E ${i + 1}`,
          texto: "Excelente experiencia en clases, los docentes explican muy claro y se aprende cada sábado.",
          rol: "Estudiante",
        }));
        await page.route("**/api/testimonios**", async (route) => {
          if (route.request().method() === "GET") {
            await route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify({ testimonios: fakeTestimonios }),
            });
          } else {
            await route.continue();
          }
        });
        await page.goto(`${FRONT}/`, { waitUntil: "domcontentloaded" });
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(800);
        const landingBody = await page.locator("body").innerText();
        await check(
          t2,
          "landing: biblioteca digital lista el libro activo",
          /Biblioteca digital/i.test(landingBody) &&
            !!libroVisibleTitulo &&
            landingBody.includes(libroVisibleTitulo)
        );

        // ---- landing dark (Lote 14): Folder y CardSwap siguen el tema ----
        await page.locator("#testimonios").scrollIntoViewIfNeeded();
        await page.waitForTimeout(700);
        const lightFolder = await page
          .locator(".folder-root")
          .first()
          .getAttribute("data-theme")
          .catch(() => null);
        await check(t2, "landing: Folder en tema claro por defecto", lightFolder === "light", String(lightFolder));
        await page.locator("header [data-theme-toggle]").first().click();
        await page.waitForTimeout(900);
        const darkFolder = await page.evaluate(() => {
          const f = document.querySelector(".folder-root");
          if (!f) return null;
          return {
            dark: document.documentElement.classList.contains("dark"),
            dataTheme: f.getAttribute("data-theme"),
            paper: getComputedStyle(f).getPropertyValue("--folder-paper").trim(),
          };
        });
        await check(
          t2,
          "landing dark: Folder cambia a tema oscuro (papel oscuro)",
          !!darkFolder &&
            darkFolder.dark &&
            darkFolder.dataTheme === "dark" &&
            darkFolder.paper === "rgb(42, 39, 53)",
          JSON.stringify(darkFolder)
        );
        await page.setViewportSize({ width: 390, height: 844 });
        await page.waitForTimeout(700);
        await page.locator("#testimonios").scrollIntoViewIfNeeded();
        await page.waitForTimeout(700);
        const darkSwap = await page.evaluate(() => {
          const root = document.querySelector(".card-swap");
          if (!root) return null;
          const card = document.querySelector(".card-swap-card");
          return {
            tile: getComputedStyle(root).getPropertyValue("--swap-tile").trim(),
            cardColor: card ? getComputedStyle(card).color : null,
          };
        });
        await check(
          t2,
          "landing dark móvil: CardSwap usa tema oscuro",
          !!darkSwap && /#3a3644/i.test(darkSwap.tile) && darkSwap.cardColor === "rgb(244, 244, 245)",
          JSON.stringify(darkSwap)
        );
        await page.locator("header [data-theme-toggle]").first().click();
        await page.waitForTimeout(300);
        await page.setViewportSize({ width: 1366, height: 900 });
        await page.unroute("**/api/testimonios**").catch(() => {});
        await page.waitForTimeout(300);

        // ---- edición de pago: no convertir a PAGADO ni pisar montos ----
        await page.goto(`${FRONT}/pagos`, { waitUntil: "domcontentloaded" });
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(1000);
        const row = page.locator("tbody tr", { hasText: "Mensualidad Marzo 2028" }).first();
        await check(t2, "fila mensual Marzo 2028 visible", (await row.count()) > 0);
        if ((await row.count()) > 0) {
          await row.getByRole("button", { name: "Editar" }).click();
          await page.waitForTimeout(500);

          // Paso "Montos": monto y montoPagado deben ser los originales
          await page.getByRole("button", { name: "Siguiente →" }).click();
          await page.waitForTimeout(300);
          await page.getByRole("button", { name: "Siguiente →" }).click();
          await page.waitForTimeout(300);
          const montoInput = page.locator("input[readonly]").first();
          const pagadoVal = await page.locator('input[type="number"]').nth(1).inputValue();
          await check(
            t2,
            "edicion: monto original 500",
            (await montoInput.inputValue()) === "500.00" || (await montoInput.inputValue()) === "500",
            await montoInput.inputValue()
          );
          await check(t2, "edicion: montoPagado original 0", parseFloat(pagadoVal) === 0, pagadoVal);

          await page.getByRole("button", { name: "Siguiente →" }).click();
          await page.waitForTimeout(300);
          const estado = await page.locator("select").first().inputValue();
          await check(t2, "edicion: estado sigue PENDIENTE", estado === "PENDIENTE", estado);

          await page.getByRole("button", { name: "Cancelar" }).click();
          await page.waitForTimeout(400);
        }

        // ---- MultiStepForm: editar con el formulario abierto no mezcla datos ----
        await page.goto(`${FRONT}/estudiantes`, { waitUntil: "domcontentloaded" });
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(1000);
        await page.getByRole("button", { name: "Nuevo estudiante" }).click();
        await page.waitForTimeout(400);
        const firstInput = page.locator("form input").first();
        await firstInput.fill("DATOS CORRUPTOS");
        const editBtns = page.locator('button:has-text("Editar")');
        if ((await editBtns.count()) > 0) {
          const nombreFila = await page.locator("tbody tr").first().locator("td").nth(1).textContent();
          await editBtns.first().click();
          await page.waitForTimeout(500);
          const title = await page.locator("form h2").textContent();
          await check(t2, "MultiStepForm: titulo de edicion", (title || "").includes("Editar"), title || "");
          const val = await page.locator("form input").first().inputValue();
          await check(
            t2,
            "MultiStepForm: valores del registro (no basura)",
            val !== "DATOS CORRUPTOS" && val.length > 0,
            val
          );
          if (nombreFila) {
            await check(
              t2,
              "MultiStepForm: coincide con la fila",
              val.trim() === nombreFila.trim(),
              `${val} vs ${nombreFila}`
            );
          }
        } else {
          await check(t2, "botones Editar estudiantes visibles", false);
        }

        await check(t2, "sin errores JS", errors.length === 0, errors.slice(0, 2).join(" | "));

        // ---- landing: el botón de tema aplica dark con wipe ----
        await page.goto(`${FRONT}/`, { waitUntil: "domcontentloaded" });
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(800);
        const landingThemeBtn = page.locator("[data-theme-toggle]").first();
        await check(t2, "tema: botón visible en landing", (await landingThemeBtn.count()) > 0);
        await landingThemeBtn.click();
        await page.waitForTimeout(250);
        const landingDark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
        const landingToggleLabel = await page
          .locator("[data-theme-toggle]")
          .first()
          .getAttribute("aria-label");
        await check(
          t2,
          "tema: landing cambia a dark y actualiza etiqueta accesible",
          landingDark && landingToggleLabel === "Activar modo claro",
          `dark=${landingDark} label=${landingToggleLabel}`
        );
        await ctx.close();
      } finally {
        await browser.close();
      }
    });

    // ================= E2E docente y header responsivo (Lote 13) =================
    await t.test("E2E docente y header responsivo", { skip: skipE2E }, async (t2) => {
      const sufijo = Date.now().toString(36);
      const emailDoc = `docente-e2e-${sufijo}@elc.edu.ni`;
      const nombreGrupo = `Grupo E2E Docente ${sufijo}`;
      const dCreate = await hit("POST", "/docentes", token, {
        nombre: "Docente E2E Test",
        correoElectronico: emailDoc,
      });
      const docenteId = dCreate.data?.docente?.id;
      const uDoc = await hit("POST", "/usuarios", token, {
        nombre: "Docente E2E Test",
        email: emailDoc,
        password: "Docente123*",
        role: "DOCENTE",
      });
      const uidDoc = uDoc.data?.usuario?.id;
      const gCreate = await hit("POST", "/grupos", token, {
        nombre: nombreGrupo,
        nivel: "BASICO",
        turno: "SABATINO",
      });
      const gid = gCreate.data?.grupo?.id;
      if (gid && docenteId) {
        await hit("POST", `/grupos/${gid}/assign-teacher`, token, { docenteId });
      }
      const eCreate = await hit("POST", "/estudiantes", token, {
        nombre: "Estudiante E2E Docente",
        fechaNacimiento: "2010-05-10",
        genero: "M",
        direccion: "Managua",
        nivel: "BASICO",
        turno: "SABATINO",
        tutorNombre: "Tutor E2E",
        tutorParentesco: "Padre",
        tutorTelefono: "88888888",
        grupoId: gid,
      });
      const estId = eCreate.data?.estudiante?.id;

      const browser = await chromium.launch();
      try {
        const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
        const page = await ctx.newPage();
        const errors = [];
        page.on("pageerror", (e) => errors.push(String(e)));

        await page.goto(`${FRONT}/login`, { waitUntil: "domcontentloaded" });
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.fill('input[type="email"]', emailDoc);
        await page.fill('input[type="password"]', "Docente123*");
        await page.click('button[type="submit"]');
        const okLogin = await page
          .waitForURL("**/docente", { timeout: 15000 })
          .then(() => true)
          .catch(() => false);
        await check(t2, "docente e2e: login → /docente", okLogin, page.url());
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(800);

        // ---- header escritorio: grupo Tema+Avatar pegado a la derecha ----
        const headerBox = await page.locator("header").boundingBox();
        const themeBox = await page.locator("header [data-theme-toggle]").boundingBox();
        const burgerDesktop = await page.locator('header button[aria-label="Abrir menu"]').boundingBox();
        await check(
          t2,
          "header escritorio: Tema+Avatar alineados a la derecha",
          !!headerBox && !!themeBox && themeBox.x > headerBox.x + headerBox.width / 2,
          JSON.stringify({ headerBox, themeBox })
        );
        await check(
          t2,
          "header escritorio: hamburguesa oculta en lg",
          burgerDesktop === null,
          JSON.stringify(burgerDesktop)
        );

        // ---- sidebar docente: Pagos y Reportes ----
        const sidebarText = await page.locator("aside").first().innerText().catch(() => "");
        await check(t2, "sidebar docente: enlace Pagos", /Pagos/i.test(sidebarText), sidebarText.slice(0, 120));
        await check(t2, "sidebar docente: enlace Reportes", /Reportes/i.test(sidebarText), sidebarText.slice(0, 120));

        // ---- grupos: el docente solo ve sus grupos y no puede crear ----
        await page.goto(`${FRONT}/grupos`, { waitUntil: "domcontentloaded" });
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(800);
        const gruposBody = await page.locator("main").innerText();
        const nuevoGrupoBtn = await page.getByRole("button", { name: "Nuevo grupo" }).count();
        await check(
          t2,
          "grupos docente: ve su grupo y no el botón Nuevo grupo",
          gruposBody.includes(nombreGrupo) && nuevoGrupoBtn === 0,
          `nuevoGrupoBtn=${nuevoGrupoBtn}`
        );

        // ---- pagos: el docente accede a la gestión de pagos ----
        await page.goto(`${FRONT}/pagos`, { waitUntil: "domcontentloaded" });
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(1000);
        const pagosH1 = await page.locator("h1").first().innerText().catch(() => "");
        await check(
          t2,
          "pagos docente: la página carga con Gestión de pagos",
          /Gestión de pagos/i.test(pagosH1),
          pagosH1
        );

        // ---- reportes del docente: índice con 4 tarjetas ----
        await page.goto(`${FRONT}/docente/reportes`, { waitUntil: "domcontentloaded" });
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(500);
        const reportesLinks = await page
          .locator('main a[href^="/docente/reportes/"]')
          .count();
        await check(
          t2,
          "docente reportes: índice con 4 tarjetas",
          reportesLinks === 4,
          `${reportesLinks} enlaces`
        );
        for (const ruta of [
          "/docente/reportes/pagos",
          "/docente/reportes/notas",
          "/docente/reportes/asistencia",
          "/docente/reportes/listas",
        ]) {
          await page.goto(`${FRONT}${ruta}`, { waitUntil: "domcontentloaded" });
          await page.waitForLoadState("networkidle").catch(() => {});
          await page.waitForTimeout(800);
          const h1 = await page.locator("h1").first().innerText().catch(() => "");
          const csvBtn = await page.getByRole("button", { name: /Exportar CSV/i }).count();
          const printBtn = await page.getByRole("button", { name: /Imprimir/i }).count();
          await check(
            t2,
            `docente ${ruta}: renderiza con CSV e impresión`,
            h1.length > 0 && csvBtn > 0 && printBtn > 0,
            `h1="${h1}" csv=${csvBtn} print=${printBtn}`
          );
        }

        // ---- header móvil (390px): hamburguesa visible y dropdown alineado ----
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(`${FRONT}/docente`, { waitUntil: "domcontentloaded" });
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(800);
        const headerMovil = await page.locator("header").boundingBox();
        const themeMovil = await page.locator("header [data-theme-toggle]").boundingBox();
        const burgerMovil = await page.locator('header button[aria-label="Abrir menu"]').boundingBox();
        await check(
          t2,
          "header móvil: hamburguesa visible y Tema+Avatar a la derecha",
          !!headerMovil &&
            !!themeMovil &&
            !!burgerMovil &&
            burgerMovil.x < headerMovil.x + headerMovil.width / 2 &&
            themeMovil.x > headerMovil.x + headerMovil.width / 2,
          JSON.stringify({ headerMovil, themeMovil, burgerMovil })
        );
        const avatarBtn = page.locator("header button:has(svg.lucide-chevron-down)").first();
        await avatarBtn.click();
        await page.waitForTimeout(300);
        const dropdownBox = await page
          .locator("header div.absolute")
          .first()
          .boundingBox()
          .catch(() => null);
        await check(
          t2,
          "header móvil: dropdown abierto alineado a la derecha",
          !!headerMovil &&
            !!dropdownBox &&
            dropdownBox.x >= 0 &&
            dropdownBox.x + dropdownBox.width <= headerMovil.x + headerMovil.width + 1 &&
            Math.abs(dropdownBox.x + dropdownBox.width - (headerMovil.x + headerMovil.width - 16)) <= 2,
          JSON.stringify({ headerMovil, dropdownBox })
        );
        await page.keyboard.press("Escape");

        // ---- sidebar móvil (Lote 14): backdrop con fade y drawer animado ----
        const backdropClosed = await page.evaluate(() => {
          const bd = document.querySelector("div.fixed.inset-0.z-30");
          if (!bd) return null;
          const cs = getComputedStyle(bd);
          return { opacity: cs.opacity, pointerEvents: cs.pointerEvents, transition: cs.transitionProperty };
        });
        await check(
          t2,
          "sidebar móvil: backdrop oculto con fade y sin bloquear clics",
          !!backdropClosed &&
            backdropClosed.opacity === "0" &&
            backdropClosed.pointerEvents === "none" &&
            /opacity/.test(backdropClosed.transition),
          JSON.stringify(backdropClosed)
        );
        await page.click('header button[aria-label="Abrir menu"]');
        const drawerOpening = await page.evaluate(() => {
          const a = document.querySelector("aside");
          const bd = document.querySelector("div.fixed.inset-0.z-30");
          const link = a.querySelector(".elc-sidebar-link");
          return {
            asideTransition: getComputedStyle(a).transitionProperty,
            backdropTransition: bd ? getComputedStyle(bd).transitionProperty : "",
            linkAnimation: link ? getComputedStyle(link).animationName : "",
          };
        });
        await check(
          t2,
          "sidebar móvil: drawer, backdrop y enlaces con animación",
          /translate/.test(drawerOpening.asideTransition) &&
            /opacity/.test(drawerOpening.backdropTransition) &&
            drawerOpening.linkAnimation === "elc-sidebar-link-in",
          JSON.stringify(drawerOpening)
        );
        await page.waitForTimeout(700);
        await page.mouse.click(360, 400);
        await page.waitForTimeout(450);
        const drawerClosed = await page.evaluate(() => {
          const bd = document.querySelector("div.fixed.inset-0.z-30");
          return { opacity: getComputedStyle(bd).opacity, pointerEvents: getComputedStyle(bd).pointerEvents };
        });
        await check(
          t2,
          "sidebar móvil: cierra con backdrop y vuelve a pointer-events none",
          drawerClosed.opacity === "0" && drawerClosed.pointerEvents === "none",
          JSON.stringify(drawerClosed)
        );

        const err = errors.find((e) => !/favicon/i.test(e));
        await check(t2, "docente e2e: sin errores JS", !err, err || "");
        await ctx.close();
      } finally {
        await browser.close();
        if (estId) await hit("DELETE", `/estudiantes/${estId}`, token);
        if (gid) await hit("DELETE", `/grupos/${gid}`, token);
        if (uidDoc) await hit("DELETE", `/usuarios/${uidDoc}`, token);
        if (docenteId) await hit("DELETE", `/docentes/${docenteId}`, token);
      }
    });
  } finally {
    // ---------- limpieza de fixtures (anio >= 2028) ----------
    for (const id of createdIds) {
      await hit("DELETE", `/pagos/${id}`, token);
    }
    for (const id of cleanupLibros) {
      await hit("DELETE", `/libros/${id}`, token);
    }
  }
});
