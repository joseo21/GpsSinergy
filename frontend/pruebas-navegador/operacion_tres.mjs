/*
 * TRES DE OPERACION (16-12-2026), en 1.440, 1.024, zoom 125/150 % y telefono:
 *
 *   BANDEJA    los atajos llenan Desde/Hasta (dia de Chile) y viajan como
 *              `fechaDesde`/`fechaHasta`; a mano tambien; «Hasta» antes de
 *              «Desde» lo dice y no pide; con filtro la tira toma `conFiltro`
 *              y lo dice; «Exportar Excel» baja lo filtrado con su nombre
 *   EDITAR     una plantilla propia se guarda con PATCH a su id (no un alta);
 *              una programacion nueva y una editada llevan la proxima
 *              ejecucion del calendario, en el futuro (no se corre al guardar)
 *   ELIMINAR   pregunta con sus programaciones y lo generado que se conserva y
 *              manda DELETE; una del catalogo no lo ofrece; sin permiso, no
 *
 *     SPEC=operacion_tres.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { readFileSync } from "node:fs"
import { firefox } from "playwright"

import { USUARIO, para } from "./datos.mjs"
import { leerXlsx } from "./leerXlsx.mjs"
// El periodo de la Bandeja es UN control desde el 29-12-2026 (alerts-0): se abre su panel.
const abrirFecha = async (pg) => { if (!(await pg.locator("[data-prueba='bandeja-fecha-panel']").isVisible())) await pg.locator("[data-prueba='bandeja-fecha-boton']").click() }


const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
  .filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const diaDeChile = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(d)
const HOY = diaDeChile(new Date())
const AYER = diaDeChile(new Date(Date.now() - 86400000))
const ALERTA = { id: 1, companyId: "company-001", reglaId: 7, reglaNombre: "Exceso 100", tipo: "exceso_velocidad", nivel: "advertencia",
  equipoId: "1", patente: "ABCD11", equipo: "Camión 1", inicio: new Date().toISOString(), fin: new Date().toISOString(),
  duracionS: 120, detalle: {}, emitida: new Date().toISOString(), antiguedadS: 60, origen: "vivo", estado: "sin_atender", atenciones: [] }
const PLANTILLA = { id: "mi-informe-1a2b3c4d", name: "Mi informe", description: "", reportTypeId: "asset-history",
  category: "operacion", module: "activos", origin: "propia", status: "active", hidden: false, filters: [], columns: [],
  widgets: [], eventRuleIds: [], outputOptions: {}, behaviorOptions: {}, companyId: "company-001" }
const PROGRAMACION = { id: "lunes-1", companyId: "company-001", templateId: PLANTILLA.id, name: "Lunes", frequency: "weekly",
  time: "08:00", weekday: 1, monthDay: 1, rangeType: "previous-day", format: "pdf", active: true,
  nextRunAt: "2027-01-04T11:00:00+00:00", parametros: {}, assetIds: [] }
const CORRIDAS = [1, 2].map((i) => ({ id: String(i), templateId: PLANTILLA.id, scheduleId: "lunes-1", name: "Mi informe",
  status: "listo", companyId: "company-001", desde: "2026-12-01", hasta: "2026-12-07", createdAt: "2026-12-08T06:00:00Z" }))
const sinBorrar = JSON.parse(JSON.stringify(USUARIO))
for (const a of sinBorrar.accesses) {
  a.permissions["reports-templates"] = { view: true, create: true, edit: true }
  for (const f of a.functions) if (f.functionId === "reports-templates") f.permissions = { view: true, create: true, edit: true }
}
sinBorrar.isPlatformAdmin = false

const nav = await firefox.launch()
const fallas = []
for (const [ancho, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${ancho}: ${t}`)
  for (const quien of ["admin", "sin-borrar"]) {
    const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, acceptDownloads: true })
    const p = await ctx.newPage()
    const errores = []
    p.on("pageerror", (e) => errores.push(String(e)))
    const preguntas = []
    p.on("dialog", (d) => { preguntas.push(d.message()); d.accept().catch(() => {}) })
    const descargas = []
    p.on("download", (d) => { if (d.suggestedFilename()) descargas.push(d) })
    const pedidos = []
    await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
    await ctx.route("**/api/**", (r) => {
      const q = r.request(); const u = new URL(q.url())
      const json = (c, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(c) })
      const ruta = u.pathname
      const cuerpo = q.postData() ? JSON.parse(q.postData()) : null
      if (!/geocode|auth/.test(ruta)) pedidos.push({ metodo: q.method(), ruta, query: Object.fromEntries(u.searchParams), cuerpo })
      if (/\/api\/auth\/(me|refresh|login)/.test(ruta) && quien === "sin-borrar") return json(sinBorrar)
      if (ruta === "/api/alertas/resumen") return json({ sinAtender: 9, enCurso: 4, hoy: 6, masViejaS: 3600, tarde: 3, corregidas: 0, criticas: 0,
        reglasActivas: 1, vehiculos: 1, porEquipo: [], conFiltro: u.searchParams.get("fechaDesde") ? { sinAtender: 1, enCurso: 0, tarde: 0 } : null })
      if (ruta === "/api/alertas/grupos") return json({ grupos: [{ clave: "1|7|" + HOY, equipoId: "1", patente: "ABCD11", equipo: "Camión 1", reglaId: 7,
        reglaNombre: "Exceso 100", tipo: "exceso_velocidad", dia: HOY, cuantas: 1, pendientes: 1, nivel: "advertencia",
        primera: ALERTA.inicio, ultima: ALERTA.inicio, alerta: ALERTA }], grupos_total: 1, alertas_total: 1, hayMas: false })
      if (ruta === "/api/alertas" && q.method() === "GET") return json([ALERTA])
      if (ruta === "/api/report-templates" && q.method() === "GET") return json([PLANTILLA])
      if (ruta === "/api/report-schedules" && q.method() === "GET") return json([PROGRAMACION])
      if (ruta === "/api/report-runs" && q.method() === "GET") return json(CORRIDAS)
      if (ruta.startsWith("/api/report-templates/") && q.method() === "PATCH") return json({ ...PLANTILLA, ...cuerpo })
      if (ruta.startsWith("/api/report-templates/") && q.method() === "DELETE") return r.fulfill({ status: 204, body: "" })
      if (ruta === "/api/report-templates" && q.method() === "POST") return json({ ...PLANTILLA, ...cuerpo, id: "OTRA-" + Date.now() }, 201)
      if (ruta === "/api/report-schedules" && q.method() === "POST") return json({ ...PROGRAMACION, ...cuerpo, ...(cuerpo?.calendar || {}) }, 201)
      if (q.method() !== "GET") return json({}, 201)
      return json(para(q.url(), q.postData()))
    })
    const ir = async (ruta) => { const go = () => p.goto(`${BASE}/app/company-001/${ruta}`, { waitUntil: "networkidle" }); await go().catch(go); await p.waitForTimeout(1200) }
    const ultimoDe = (ruta, metodo = "GET") => pedidos.filter((x) => x.ruta === ruta && x.metodo === metodo).at(-1)

    if (quien === "admin") {
      // ── a) BANDEJA ──
      try {
        await ir("alertas")
        await abrirFecha(p); await p.locator("[data-prueba='bandeja-fecha']").selectOption("ayer"); await p.waitForTimeout(700)
        const g = ultimoDe("/api/alertas/grupos")
        await abrirFecha(p); const desde = await p.locator("[data-prueba='bandeja-desde']").inputValue()
        if (g?.query.fechaDesde !== AYER || g?.query.fechaHasta !== AYER || desde !== `${AYER.slice(8, 10)}-${AYER.slice(5, 7)}-${AYER.slice(0, 4)}`) falla(`Bandeja: «Ayer» pidió ${JSON.stringify(g?.query)} con Desde ${desde}`)
        const tira = await p.locator("[data-prueba='tira-sin-iniciar']").innerText()
        const nota = await p.locator("[data-prueba='tira-con-filtro']").count()
        if (tira !== "1" || !nota) falla(`Bandeja: con filtro la tira dice ${tira} (nota ${nota})`)
        await abrirFecha(p); await p.locator("[data-prueba='bandeja-desde']").fill(AYER)
        await abrirFecha(p); await p.locator("[data-prueba='bandeja-hasta']").fill(HOY); await p.locator("[data-prueba='bandeja-hasta']").press("Tab"); await p.waitForTimeout(700)
        const g2 = ultimoDe("/api/alertas/grupos")
        if (g2?.query.fechaHasta !== HOY) falla(`Bandeja: a mano pidió ${JSON.stringify(g2?.query)}`)
        await abrirFecha(p); await p.locator("[data-prueba='bandeja-desde']").fill(HOY); await p.locator("[data-prueba='bandeja-desde']").press("Tab"); await p.waitForTimeout(700)
        const antes = pedidos.length
        await abrirFecha(p); await p.locator("[data-prueba='bandeja-hasta']").fill(AYER); await p.locator("[data-prueba='bandeja-hasta']").press("Tab"); await p.waitForTimeout(700)
        // El campo lo rechaza solo (su minimo es Desde) y dice por que (17-12-2026).
        const error = (await p.locator("[data-prueba='bandeja-error-fecha']").innerText().catch(() => ""))
          || ((await p.locator("[data-prueba='bandeja-hasta']").getAttribute("aria-invalid")) === "true"
            ? await p.locator("[data-prueba='bandeja-hasta']").getAttribute("title") : "")
        const pidio = pedidos.slice(antes).some((x) => x.ruta === "/api/alertas/grupos")
        if (!/anterior|antes del/.test(error || "") || pidio) falla(`Bandeja: «Hasta» antes de «Desde»: «${error}», pidió ${pidio}`)
        await abrirFecha(p); await p.locator("[data-prueba='bandeja-fecha']").selectOption("hoy"); await p.waitForTimeout(700)
        descargas.length = 0
        await p.locator("[data-prueba='bandeja-exportar']").click()
        const t = Date.now(); while (!descargas.length && Date.now() - t < 20000) await p.waitForTimeout(200)
        const d = descargas[0]
        const nombre = d?.suggestedFilename() || ""
        let texto = ""
        if (d) texto = Object.values(leerXlsx(readFileSync(await d.path())).hojas).flat(2).join("\n")
        const lista = ultimoDe("/api/alertas")
        if (nombre !== `Alertas_Sinergy-Interno_${HOY}_${HOY}.xlsx` || !/Exceso 100/.test(texto) || lista?.query.fechaDesde !== HOY)
          falla(`Bandeja: el Excel «${nombre}», trae la alerta ${/Exceso 100/.test(texto)}, pidió ${JSON.stringify(lista?.query)}`)
        else console.log(`  ${ancho.padEnd(9)} Bandeja: atajos, a mano, error, tira con filtro y ${nombre}`)
      } catch (e) { falla(`Bandeja: ${String(e.message).split("\n")[0]}`) }
    }

    // ── b) y c) INFORMES ──
    try {
      await ir("informes")
      // «Eliminar» A LA VISTA en la tarjeta (29-12-2026, fd0d3fc0): solo con permiso y en los propios.
      const delTarjeta = p.locator(`[data-prueba="eliminar-${PLANTILLA.id}"], [data-prueba="eliminar-lista-${PLANTILLA.id}"]`).filter({ visible: true })
      const delCatalogo = p.locator("article, div").filter({ has: p.getByText("Kilometraje diario", { exact: true }) }).last().locator('[data-prueba^="eliminar-"]')
      if (quien === "sin-borrar" && await delTarjeta.count()) falla("Informes: sin permiso de eliminar la tarjeta ofrece «Eliminar»")
      if (quien !== "sin-borrar" && !(await delTarjeta.count())) falla("Informes: la tarjeta de un informe propio no ofrece «Eliminar»")
      if (await delCatalogo.count()) falla("Informes: una del catálogo ofrece «Eliminar» en la tarjeta")
      if (quien !== "sin-borrar" && await delTarjeta.count()) {
        pedidos.length = 0
        await delTarjeta.first().click(); await p.waitForTimeout(1000)
        const delDirecto = ultimoDe(`/api/report-templates/${PLANTILLA.id}`, "DELETE")
        if (!/Se eliminará el informe/.test(preguntas.at(-1) || "") || !delDirecto) falla(`Informes: «Eliminar» de la tarjeta preguntó «${preguntas.at(-1)}» y DELETE ${Boolean(delDirecto)}`)
        else console.log(`  ${ancho.padEnd(9)} Informes: «Eliminar» en la tarjeta pregunta y borra`)
        await ir("informes")
      }
      const tarjeta = p.locator("article, div").filter({ has: p.getByText("Mi informe", { exact: true }) }).filter({ has: p.getByRole("button", { name: "Editar" }) }).last()
      await tarjeta.getByRole("button", { name: "Editar" }).click(); await p.waitForTimeout(600)
      const eliminar = p.locator('[data-prueba="plantilla-eliminar"]')
      if (quien === "sin-borrar") {
        if (await eliminar.count()) falla("Informes: sin permiso de eliminar igual se ofrece «Eliminar»")
        else console.log(`  ${ancho.padEnd(9)} Informes: sin permiso de eliminar no se ofrece`)
      } else {
        await p.getByRole("button", { name: /^Datos$/i }).first().click(); await p.waitForTimeout(400)
        await p.getByPlaceholder("Kilometraje mensual").filter({ visible: true }).first().fill("Mi informe semanal")
        pedidos.length = 0
        await p.getByRole("button", { name: "Guardar", exact: true }).last().click(); await p.waitForTimeout(800)
        const patch = ultimoDe(`/api/report-templates/${PLANTILLA.id}`, "PATCH")
        const post = ultimoDe("/api/report-templates", "POST")
        if (!patch || post || patch.cuerpo?.name !== "Mi informe semanal") falla(`Informes: editar mandó PATCH ${Boolean(patch)} / POST ${Boolean(post)} (${patch?.cuerpo?.name})`)
        await ir("informes")
        await p.locator("article, div").filter({ has: p.getByText("Mi informe", { exact: true }) }).filter({ has: p.getByRole("button", { name: "Editar" }) }).last()
          .getByRole("button", { name: "Editar" }).click(); await p.waitForTimeout(600)
        pedidos.length = 0
        await eliminar.click(); await p.waitForTimeout(1000)
        const pregunta = preguntas.at(-1) || ""
        const del = ultimoDe(`/api/report-templates/${PLANTILLA.id}`, "DELETE")
        if (!/su programación/.test(pregunta) || !/Los 2 informes ya generados se conservan en Generados/.test(pregunta) || !del)
          falla(`Informes: eliminar preguntó «${pregunta}» y DELETE ${Boolean(del)}`)
        // Una del catalogo no ofrece eliminar.
        await ir("informes")
        await p.locator("article, div").filter({ has: p.getByText("Kilometraje diario", { exact: true }) }).filter({ has: p.getByRole("button", { name: "Editar" }) }).last()
          .getByRole("button", { name: "Editar" }).click().catch(() => {}); await p.waitForTimeout(600)
        if (await eliminar.count()) falla("Informes: una del catálogo ofrece «Eliminar»")
        // Programaciones: editar y crear llevan la proxima del calendario.
        await ir("informes")
        await p.getByRole("button", { name: "Programados" }).first().click(); await p.waitForTimeout(600)
        await p.locator('[data-prueba="programacion-editar-lunes-1"]').click(); await p.waitForTimeout(800)
        await p.locator('[data-prueba="dialogo-programar"] [data-prueba="hora"]').first().selectOption("10")
        pedidos.length = 0
        await p.locator('[data-prueba="guardar-programacion"]').click(); await p.waitForTimeout(800)
        const prog = ultimoDe("/api/report-schedules", "POST")
        const proxima = Date.parse(prog?.cuerpo?.nextRunAt || "")
        if (prog?.cuerpo?.id !== "lunes-1" || !(proxima > Date.now()) || prog?.cuerpo?.nextRunAt === PROGRAMACION.nextRunAt)
          falla(`Informes: la programación editada mandó id ${prog?.cuerpo?.id}, próxima ${prog?.cuerpo?.nextRunAt}`)
        else console.log(`  ${ancho.padEnd(9)} Informes: PATCH al editar, Eliminar con «${pregunta.slice(0, 70)}…», catálogo sin Eliminar, programación con la próxima ${prog.cuerpo.nextRunAt}`)
      }
    } catch (e) { await p.screenshot({ path: `/salida/informes-${ancho}-${quien}.png` }).catch(() => {}); falla(`Informes (${quien}): ${String(e.message).split("\n")[0]}`) }

    if (errores.length) falla(`${quien}: ${errores.join(" | ")}`)
    await ctx.close()
  }
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log(`OK operacion_tres (${ANCHOS.length} anchos)`)
