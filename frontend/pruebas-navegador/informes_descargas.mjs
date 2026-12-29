/*
 * LAS DESCARGAS DE INFORMES Y LOS GRUPOS NUEVOS (15-12-2026).
 *
 *   DESCARGAS   los 17 informes: se eligen 2 de 5 vehiculos, se genera, y
 *               «Exportar PDF» y «Exportar Excel» bajan UN archivo que abre,
 *               nombrado «<Informe>_Sinergy-Interno_<desde>_<hasta>», que
 *               trae a los elegidos y a ningun otro. Con DOS CLICS SEGUIDOS
 *               sale un solo archivo, y el boton dice «Generando…» mientras.
 *   GENERADOS   el PDF y el Excel de una corrida programada bajan con el
 *               enlace que da la API, y el boton tambien se sostiene.
 *   GRUPOS      se crea un grupo en el filtro de Flota y, SIN RECARGAR, se va
 *               a Informes: aparece en el filtro de «Ejecutar informe» (y
 *               filtra a sus 2 vehiculos) y en el «Grupo» de «Programar».
 *
 * A 1.440, 1.024, zoom 125/150 % y telefono.
 *
 *     SPEC=informes_descargas.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 *     SOLO="Kilometraje diario" ANCHOS=1440 SPEC=...   (para acotar)
 */
import { strict as assert } from "node:assert"
import { readFileSync } from "node:fs"
import { firefox } from "playwright"

import { ANTES_DE_GENERAR, INFORMES, PERIODO, para } from "./datos.mjs"
import { leerXlsx } from "./leerXlsx.mjs"

const BASE = process.env.BASE_URL
const CINCO = [1, 2, 3, 4, 5].map((i) => ({
  id: String(i), imei: `86512407200000${i}`, nombre: `Camión ${i}`, name: `Camión ${i}`,
  patente: `ABCD1${i}`, plate: `ABCD1${i}`, companyId: "company-001", tenantId: 1,
  assetType: "truck", tipo: "truck", modelo: "teltonika-fmc130", activo: true, estado: "detenido",
  lat: -33.45 + i * 0.01, lng: -70.66 + i * 0.01, metadata: {}, tags: [], assetTagIds: [],
}))
const LISTA = CINCO.map((c) => ({ deviceId: Number(c.id), vehiculo: c.nombre }))
const filtrar = (o, ids) => {
  if (Array.isArray(o)) {
    return o.filter((x) => {
      const id = x && typeof x === "object" ? (x.device_id ?? x.deviceId) : undefined
      return id === undefined || id === null || ids.has(String(id))
    }).map((x) => filtrar(x, ids))
  }
  if (o && typeof o === "object") {
    return Object.fromEntries(Object.entries(o).map(([k, v]) =>
      [k, /^\d+$/.test(k) && v && typeof v === "object" && !ids.has(k) && !Array.isArray(o) && k.length < 6 ? undefined : filtrar(v, ids)]))
  }
  return o
}
// Lo mismo que `utils/reports/nombreDeDescarga.js`, escrito aparte: si la
// regla cambia en un lado, la prueba lo dice.
const parte = (t) => String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
  .filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const MOVILES = new Set(["telefono"])
const NOMBRES = INFORMES.filter((n) => !process.env.SOLO || process.env.SOLO.split(",").includes(n))
const AJENOS = ["Camión 3", "Camión 4", "Camión 5"]
const CORRIDA = { id: "501", name: "Kilometraje diario", templateId: "daily-km", status: "listo", desde: "2026-12-01T03:00:00+00:00",
  hasta: "2026-12-07T03:00:00+00:00", createdAt: "2026-12-08T06:00:00+00:00", completedAt: "2026-12-08T06:00:05+00:00",
  archivoPdf: "x.pdf", archivoXlsx: "x.xlsx", parametros: {}, companyId: "company-001" }

const nav = await firefox.launch()
const fallas = []
for (const [ancho, w, h, dpr] of ANCHOS) {
  const movil = MOVILES.has(ancho)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, acceptDownloads: true })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  const descargas = []
  // El visor del PDF, en Firefox sin pantalla, llega como una «descarga» SIN
  // nombre: no es un boton, no cuenta.
  p.on("download", (d) => { if (d.suggestedFilename()) descargas.push(d) })
  const grupos = []
  let pedidosDeGrupos = 0
  let firmas = 0
  let vaciar = false
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const url = new URL(r.request().url())
    const metodo = r.request().method()
    const json = (cuerpo, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(cuerpo) })
    if (url.pathname === "/api/vehicle-groups") {
      if (metodo === "POST") {
        const c = JSON.parse(r.request().postData() || "{}")
        const g = { id: String(70 + grupos.length), name: c.name, description: "", active: true, assetIds: c.assetIds || [], companyId: "company-001", managed: true }
        grupos.push(g)
        return json(g, 201)
      }
      pedidosDeGrupos += 1
      return json(grupos)
    }
    if (url.pathname === "/api/report-runs" || url.pathname === "/api/report-runs/") return json([CORRIDA])
    const firma = url.pathname.match(/^\/api\/report-runs\/501\/archivo$/)
    if (firma) {
      firmas += 1
      const f = url.searchParams.get("formato")
      return json({ url: `${BASE}/s3-falso/Kilometraje-diario_Sinergy-Interno_2026-12-01_2026-12-07_generado-2026-12-08-03-00.${f}`, expiraEn: 300 })
    }
    if (metodo !== "GET") return json({}, 201)
    let cuerpo = /^\/api\/(devices|activos|assets)$/.test(url.pathname) ? CINCO : para(r.request().url())
    if (/\/api\/informes\/(viajes|eventos-reglas|visitas-geocercas)\/opciones/.test(url.pathname)) cuerpo = { ...cuerpo, vehiculos: LISTA }
    if (/\/api\/informes\/temperatura\/equipos/.test(url.pathname)) cuerpo = { equipos: LISTA.map((v) => ({ ...v, sondas: 1 })) }
    const equipos = url.searchParams.get("equipos")
    if (/^\/api\/(informes|viajes)/.test(url.pathname) && !/opciones|estimacion|\/equipos$/.test(url.pathname)) {
      if (equipos && cuerpo && typeof cuerpo === "object") {
        const ids = new Set(vaciar ? ["999"] : equipos.split(","))
        cuerpo = { ...filtrar(cuerpo, ids), vehiculosDelInforme: ids.size }
      }
    }
    return json(cuerpo)
  })
  // El «S3» de las corridas: un archivo de verdad, con Content-Disposition.
  await ctx.route("**/s3-falso/**", (r) => {
    const nombre = decodeURIComponent(new URL(r.request().url()).pathname.split("/").pop())
    const pdf = nombre.endsWith(".pdf")
    return r.fulfill({ status: 200, headers: { "Content-Disposition": `attachment; filename="${nombre}"`,
      "Content-Type": pdf ? "application/pdf" : "application/octet-stream" },
      body: pdf ? "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n" : "PK\u0003\u0004" })
  })
  const ir = async (ruta) => {
    for (let i = 1; ; i += 1) {
      try { await p.goto(`${BASE}${ruta}`, { waitUntil: "networkidle" }); return } catch (e) {
        if (i === 3 || !/NS_BINDING_ABORTED/.test(String(e))) throw e
        await p.waitForTimeout(1500)
      }
    }
  }
  const abrir = async (nombre, boton) => {
    await p.locator("article, div").filter({ has: p.getByText(nombre, { exact: true }) })
      .filter({ has: p.getByRole("button", { name: boton }) }).last()
      .getByRole("button", { name: boton }).click()
  }
  const elegirDos = async () => {
    if (movil) await p.locator('[data-prueba="tarjeta-vehiculos"]').click()
    const casillas = p.locator('[data-prueba="casilla-vehiculo"]')
    await casillas.first().waitFor({ timeout: 20000 })
    for (let i = 0; i < 2; i += 1) await casillas.nth(i).check()
    if (movil) await p.locator('[data-prueba="listo-vehiculos"]').click()
  }
  const cerrarDialogo = async () => {
    await p.keyboard.press("Escape")
    await p.waitForTimeout(300)
    // Con un filtro tocado el cuadro pregunta antes de descartar (tanda 5).
    const descartar = p.getByRole("button", { name: "Descartar" }).filter({ visible: true })
    if (await descartar.count()) { await descartar.first().click(); await p.waitForTimeout(300) }
    if (await p.locator('[data-prueba="dialogo-ejecutar"], [data-prueba="dialogo-programar"]').first().isVisible().catch(() => false)) {
      await p.getByRole("button", { name: /^(Cancelar|Cerrar)$/ }).last().click().catch(() => {})
      await p.waitForTimeout(300)
      if (await descartar.count()) { await descartar.first().click(); await p.waitForTimeout(300) }
    }
  }
  // Baja con un clic (o con dos seguidos) y dice que salio.
  const bajar = async (prueba, { doble = false } = {}) => {
    const boton = p.locator(`[data-prueba="${prueba}"]`)
    descargas.length = 0
    if (doble) await boton.dblclick()
    else await boton.click()
    const enSeguida = (await boton.innerText().catch(() => "")).trim()
    const t = Date.now()
    while (!descargas.length && Date.now() - t < 60000) await p.waitForTimeout(200)
    await p.waitForTimeout(2500)
    return { cuantos: descargas.length, d: descargas[0], enSeguida }
  }

  // ── LAS DESCARGAS DE LOS 17 ────────────────────────────────────────────
  await ir("/app/company-001/informes")
  for (const nombre of NOMBRES) {
    const falla = (t) => fallas.push(`${ancho} · ${nombre}: ${t}`)
    try {
      await abrir(nombre, "Ejecutar")
      await p.locator('[data-prueba="dialogo-ejecutar"]').waitFor({ timeout: 20000 })
      await p.locator('[data-prueba="desde"]').fill(PERIODO.desde)
      await p.locator('[data-prueba="hasta"]').fill(PERIODO.hasta)
      await elegirDos()
      if (movil && ANTES_DE_GENERAR[nombre]) await p.locator('[data-prueba="mas-filtros"]').click()
      await ANTES_DE_GENERAR[nombre]?.(p)
      await p.locator('[data-prueba="generar"]').click()
      await p.waitForFunction(() => { const b = document.querySelector('[data-prueba="exportar-pdf"]'); return b && !b.disabled }, null, { timeout: 90000 })
      const esperado = `${parte(nombre)}_Sinergy-Interno_${PERIODO.desde}_${PERIODO.hasta}`
      // PDF, un clic
      const pdf = await bajar("exportar-pdf")
      if (pdf.cuantos !== 1) falla(`«Exportar PDF» bajo ${pdf.cuantos} archivos`)
      if (pdf.enSeguida !== "Generando…") falla(`«Exportar PDF» dice «${pdf.enSeguida}» mientras baja`)
      if (pdf.d) {
        if (pdf.d.suggestedFilename() !== `${esperado}.pdf`) falla(`el PDF se llama «${pdf.d.suggestedFilename()}» y no «${esperado}.pdf»`)
        const b = readFileSync(await pdf.d.path())
        const texto = b.toString("latin1")
        if (b.subarray(0, 5).toString() !== "%PDF-" || !/%%EOF\s*$/.test(texto.slice(-64))) falla("el PDF no abre")
        const nombra = (n) => texto.includes(n) || texto.includes(n.replace("ó", "\\363"))
        const ajenos = AJENOS.filter(nombra)
        if (ajenos.length) falla(`el PDF trae a ${ajenos}`)
      }
      // PDF, dos clics seguidos
      const doble = await bajar("exportar-pdf", { doble: true })
      if (doble.cuantos !== 1) falla(`con dos clics seguidos bajaron ${doble.cuantos} PDF`)
      // Excel
      const verExcel = p.getByRole("button", { name: /^Excel$/ })
      if (await verExcel.count()) { await verExcel.first().click(); await p.waitForTimeout(500) }
      const xls = await bajar("exportar-excel")
      if (xls.cuantos !== 1) falla(`«Exportar Excel» bajo ${xls.cuantos} archivos`)
      if (xls.d) {
        if (xls.d.suggestedFilename() !== `${esperado}.xlsx`) falla(`el Excel se llama «${xls.d.suggestedFilename()}»`)
        let texto = ""
        try { texto = Object.values(leerXlsx(readFileSync(await xls.d.path())).hojas).flat(2).join("\n") } catch (e) { falla(`el Excel no abre: ${e.message}`) }
        const ajenos = AJENOS.filter((n) => texto.includes(n))
        if (ajenos.length) falla(`el Excel trae a ${ajenos}`)
      }
      console.log(`  ${ancho.padEnd(9)} ${nombre}: ${pdf.d?.suggestedFilename() || "-"} · doble ${doble.cuantos} · ${xls.d?.suggestedFilename() || "-"}`)
    } catch (e) {
      falla(String(e.message).split("\n")[0])
    }
    await cerrarDialogo()
  }

  // ── UN INFORME SIN DATOS TAMBIEN SE BAJA ──────────────────────────────
  // En produccion (15-12-2026) Excesos sin excesos para los elegidos armaba
  // su PDF y dejaba «Exportar» deshabilitado para siempre.
  if (!process.env.SOLO || process.env.SOLO.includes("Excesos de velocidad")) {
    try {
      vaciar = true
      await ir("/app/company-001/informes")
      await abrir("Excesos de velocidad", "Ejecutar")
      await p.locator('[data-prueba="dialogo-ejecutar"]').waitFor({ timeout: 20000 })
      await p.locator('[data-prueba="desde"]').fill(PERIODO.desde)
      await p.locator('[data-prueba="hasta"]').fill(PERIODO.hasta)
      await elegirDos()
      await p.locator('[data-prueba="generar"]').click()
      const habilitado = await p.waitForFunction(() => { const b = document.querySelector('[data-prueba="exportar-pdf"]'); return b && !b.disabled }, null, { timeout: 30000 }).then(() => true).catch(() => false)
      if (!habilitado) fallas.push(`${ancho} · sin datos: «Exportar PDF» queda deshabilitado`)
      else {
        const dice = await p.locator('[data-prueba="informe-sin-datos"]').innerText().catch(() => "")
        if (dice !== "Sin excesos en el período para los vehículos elegidos") fallas.push(`${ancho} · sin datos: la vista previa dice «${dice}»`)
        const r = await bajar("exportar-pdf")
        if (r.cuantos !== 1) fallas.push(`${ancho} · sin datos: bajaron ${r.cuantos} PDF`)
        else if (!/Sin excesos en el per(?:\\355|í)odo para los veh(?:\\355|í)culos elegidos/.test(readFileSync(await r.d.path()).toString("latin1")))
          fallas.push(`${ancho} · sin datos: el PDF no lo dice`)
        const verExcel = p.getByRole("button", { name: /^Excel$/ })
        if (await verExcel.count()) { await verExcel.first().click(); await p.waitForTimeout(500) }
        const x = await bajar("exportar-excel")
        if (x.cuantos !== 1) fallas.push(`${ancho} · sin datos: bajaron ${x.cuantos} Excel`)
        console.log(`  ${ancho.padEnd(9)} Excesos sin datos: ${r.d?.suggestedFilename()} y ${x.d?.suggestedFilename()}`)
      }
    } catch (e) { fallas.push(`${ancho} · sin datos: ${String(e.message).split("\n")[0]}`) }
    vaciar = false
    await cerrarDialogo()
  }

  // ── EVENTOS DE REGLAS SIN REGLA: lo dice ──────────────────────────────
  if (!process.env.SOLO || process.env.SOLO.includes("Eventos de reglas")) {
    try {
      await ir("/app/company-001/informes")
      await abrir("Eventos de reglas", "Ejecutar")
      await p.locator('[data-prueba="dialogo-ejecutar"]').waitFor({ timeout: 20000 })
      await p.waitForTimeout(1500)
      const aviso = await p.locator('[data-prueba="falta-regla"]').filter({ visible: true }).first().innerText().catch(() => "")
      const apagado = await p.locator('[data-prueba="generar"]').filter({ visible: true }).first().isDisabled()
      if (aviso !== "Elige al menos una regla para generar el informe." || !apagado) fallas.push(`${ancho} · Eventos sin regla: aviso «${aviso}», Generar ${apagado ? "apagado" : "habilitado"}`)
      else console.log(`  ${ancho.padEnd(9)} Eventos sin regla: «${aviso}»`)
    } catch (e) { fallas.push(`${ancho} · Eventos sin regla: ${String(e.message).split("\n")[0]}`) }
    await cerrarDialogo()
  }

  // ── GENERADOS ─────────────────────────────────────────────────────────
  try {
    await ir("/app/company-001/informes")
    await p.getByRole("button", { name: /Generados/ }).first().click()
    for (const f of ["pdf", "xlsx"]) {
      firmas = 0
      const r = await bajar(`bajar-${f}-501`, { doble: f === "pdf" })
      const nombre = r.d?.suggestedFilename() || "-"
      if (r.cuantos !== 1 || firmas !== 1) fallas.push(`${ancho} · Generados ${f}: ${r.cuantos} archivos, ${firmas} pedidos de enlace`)
      if (!/^Kilometraje-diario_Sinergy-Interno_2026-12-01_2026-12-07_generado-2026-12-08-03-00\.(pdf|xlsx)$/.test(nombre)) fallas.push(`${ancho} · Generados ${f}: «${nombre}»`)
      if (r.enSeguida !== "Generando…") fallas.push(`${ancho} · Generados ${f}: el boton dice «${r.enSeguida}»`)
    }
    console.log(`  ${ancho.padEnd(9)} Generados: PDF y Excel con su nombre, uno por clic`)
    await p.keyboard.press("Escape")
  } catch (e) { fallas.push(`${ancho} · Generados: ${String(e.message).split("\n")[0]}`) }

  // ── UN GRUPO NUEVO, SIN RECARGAR ──────────────────────────────────────
  let etapa = ""
  try {
    etapa = "abrir el filtro de flota"
    const nombreGrupo = `Zona prueba ${ancho}`
    await ir("/app/company-001/activos")
    await p.waitForTimeout(1500)
    // El filtro de flota del encabezado. En el telefono no esta: se crea con
    // la ventana ancha y se vuelve al tamaño del telefono (sin recargar).
    let filtro = p.locator("button", { hasText: "Filtros flota" }).filter({ visible: true }).first()
    const ensanchar = !(await filtro.count())
    if (ensanchar) {
      await p.setViewportSize({ width: 1440, height: 900 })
      await p.waitForTimeout(600)
      filtro = p.locator("button", { hasText: "Filtros flota" }).filter({ visible: true }).first()
    }
    await filtro.click()
    etapa = "solapa Grupos"
    await p.getByRole("button", { name: "Grupos", exact: true }).filter({ visible: true }).first().click()
    etapa = "+ Crear y elegir"
    await p.getByRole("button", { name: "+ Crear" }).filter({ visible: true }).first().click()
    await p.getByPlaceholder("Ej: Camiones, Zona norte...").fill(nombreGrupo)
    for (const patente of ["ABCD11", "ABCD13"]) await p.getByRole("checkbox", { name: new RegExp(patente) }).check({ force: true })
    await p.getByRole("button", { name: "Crear grupo" }).click()
    await p.waitForTimeout(800)
    await p.keyboard.press("Escape")
    if (ensanchar) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(600) }
    etapa = "ir a Informes"
    const antes = pedidosDeGrupos
    // A Informes por la barra, SIN RECARGAR (es la misma pagina).
    const cargas = await p.evaluate(() => performance.getEntriesByType("navigation").length)
    await p.evaluate(() => window.history.pushState({}, "", "/app/company-001/informes"))
    await p.evaluate(() => window.dispatchEvent(new PopStateEvent("popstate")))
    await p.getByRole("button", { name: "Ejecutar" }).first().waitFor({ timeout: 20000 })
    await abrir("Kilometraje diario", "Ejecutar")
    await p.locator('[data-prueba="dialogo-ejecutar"]').waitFor({ timeout: 20000 })
    if (movil) await p.locator('[data-prueba="tarjeta-vehiculos"]').click()
    const select = p.locator('[data-prueba="grupo-vehiculos"]').filter({ visible: true }).first()
    await select.waitFor({ timeout: 10000 })
    const opciones = await select.locator("option").allInnerTexts()
    if (!opciones.some((o) => o.startsWith(`${nombreGrupo} (2)`))) fallas.push(`${ancho} · Ejecutar: el filtro ofrece ${opciones.join(", ")}`)
    await select.selectOption({ label: `${nombreGrupo} (2)` }).catch(() => {})
    await p.waitForTimeout(400)
    etapa = "filtro de Ejecutar"
    const filas = await p.locator('[data-prueba="fila-vehiculo"]').filter({ visible: true }).count()
    if (filas !== 2) fallas.push(`${ancho} · Ejecutar: el grupo deja ${filas} vehiculos y no 2`)
    if (movil) await p.locator('[data-prueba="listo-vehiculos"]').click().catch(() => {})
    await cerrarDialogo()
    etapa = "Programar"
    await abrir("Kilometraje diario", "Programar")
    await p.locator('[data-prueba="dialogo-programar"]').waitFor({ timeout: 20000 })
    await p.waitForTimeout(800)
    const enProgramar = await p.locator('[data-prueba="dialogo-programar"] select option').allInnerTexts()
    if (!enProgramar.some((o) => o.trim() === nombreGrupo)) fallas.push(`${ancho} · Programar: «Grupo» ofrece ${enProgramar.filter((o) => /grupo|Zona/i.test(o)).join(", ")}`)
    const recargo = (await p.evaluate(() => performance.getEntriesByType("navigation").length)) !== cargas
    if (recargo) fallas.push(`${ancho} · la pagina se recargo`)
    if (pedidosDeGrupos <= antes) fallas.push(`${ancho} · abrir los cuadros no volvio a pedir los grupos`)
    console.log(`  ${ancho.padEnd(9)} grupo «${nombreGrupo}»: en Ejecutar (${filas} vehiculos) y en Programar, sin recargar`)
    await cerrarDialogo()
  } catch (e) {
    await p.screenshot({ path: `/salida/grupos-${ancho}.png` }).catch(() => {})
    fallas.push(`${ancho} · grupos (${etapa}): ${String(e.message).split("\n")[0]}`)
  }

  if (errores.length) fallas.push(`${ancho}: ${errores.join(" | ")}`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log(`OK informes_descargas (${NOMBRES.length} informes x ${ANCHOS.length} anchos)`)
