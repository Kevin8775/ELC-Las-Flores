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

    // ---------- invariantes generales ----------
    const all = await hit("GET", "/pagos", token);
    const over = (all.data?.pagos || []).filter(
      (p) => Number(p.montoPagado) > Number(p.monto) + 0.001
    );
    await check(t, "ningun pago con pagado > monto", over.length === 0, `${over.length} violaciones`);

    // ================= Frontend =================
    await t.test("E2E del panel", { skip: skipE2E }, async (t2) => {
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
        await check(t2, "sidebar: Carrusel eliminado", !/Carrusel/i.test(sidebarText));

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
        await check(t2, "reportes: indice lista los 9 reportes", reportesLinks >= 9, `${reportesLinks} enlaces`);
        for (const ruta of [
          "/reportes/docentes-grupos",
          "/reportes/inventario",
          "/reportes/historial-academico",
          "/reportes/deudores",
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
  } finally {
    // ---------- limpieza de fixtures (anio >= 2028) ----------
    for (const id of createdIds) {
      await hit("DELETE", `/pagos/${id}`, token);
    }
  }
});
