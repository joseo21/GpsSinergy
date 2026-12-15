/*
 * RELEVAMIENTO DE LAS DESCARGAS DE INFORMES Y DEL FILTRO DE GRUPOS
 * (15-12-2026), de solo lectura en produccion (el verificador aborta todo lo
 * que no sea GET a /api/).
 *
 *   Informes   los 17: genera con 2 vehiculos (si el informe los pide), baja
 *              PDF y Excel, anota nombre, si abre, si trae a los elegidos, y
 *              que pasa con DOS CLICS SEGUIDOS en «Exportar PDF»
 *   Generados  las primeras corridas: PDF y Excel desde el historial
 *   Flota      la solapa Informes, con «Kilometraje diario»
 *   Grupos     los del filtro de «Ejecutar informe» contra /api/vehicle-groups
 *
 *     GUION=relevar_descargas.mjs EXIGIR=0 ./pruebas-navegador/produccion/verificar.sh
 *     INFORMES="Kilometraje diario" GUION=...   (algunos)
 */
import fs from "node:fs"
import { firefox } from "playwright"
import { leerXlsx } from "./leerXlsx.mjs"

const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const EMPRESA = "company-001"
const SOLO = (process.env.INFORMES || "").split(",").map((s) => s.trim()).filter(Boolean)
const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
await ctx.route("**/api/**", (r) => (r.request().method() !== "GET" && !/auth\/(login|refresh|logout)|geocode\/lookup$/.test(r.request().url()) ? r.abort() : r.continue()))
const p = await ctx.newPage()
const descargas = []
p.on("download", (d) => descargas.push(d))
await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" })
await p.fill("input[autocomplete='username']", process.env.VERIFICADOR_USUARIO)
await p.fill("input[autocomplete='current-password']", process.env.VERIFICADOR_CLAVE)
await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }), p.click("button[type='submit']")])
await p.waitForLoadState("networkidle").catch(() => {})

const filas = []
const anota = (lugar, boton, hoy, causa = "") => { filas.push({ lugar, boton, hoy, causa }); console.log(`  ${lugar} | ${boton} | ${hoy}${causa ? ` | ${causa}` : ""}`) }
const ir = async (ruta) => { for (let i = 0; i < 3; i += 1) { try { await p.goto(`${BASE}/app/${EMPRESA}/${ruta}`, { waitUntil: "networkidle", timeout: 60000 }); return } catch { await p.waitForTimeout(1500) } } }
const clave = (t) => String(t).split(" - ")[0].trim()

// Lo que se puede decir de un archivo bajado.
const examinar = async (d, elegidas) => {
  const nombre = d.suggestedFilename()
  const ruta = await d.path().catch(() => null)
  if (!ruta) return { nombre, abre: "no bajo", trae: "" }
  const bytes = fs.readFileSync(ruta)
  let abre, texto = ""
  if (/\.pdf$/i.test(nombre)) {
    abre = bytes.subarray(0, 5).toString() === "%PDF-" && /%%EOF\s*$/.test(bytes.subarray(-64).toString("latin1")) ? "abre" : "NO abre"
    texto = bytes.toString("latin1")
  } else if (/\.xlsx$/i.test(nombre)) {
    try { texto = Object.values(leerXlsx(bytes).hojas).flat(3).join("\n"); abre = "abre" } catch (e) { abre = `NO abre (${e.message})` }
  } else abre = `tipo raro (${bytes.subarray(0, 4).toString("hex")})`
  const faltan = elegidas.filter((k) => !texto.includes(k))
  const trae = elegidas.length ? `${elegidas.length - faltan.length}/${elegidas.length} elegidos${faltan.length ? ` (no nombra ${faltan.join(", ")})` : ""}` : ""
  return { nombre, abre, trae, bytes: bytes.length }
}
const nombreClaro = (n) => {
  const falta = []
  if (!/kilom|exceso|motor|combust|temperat|evento|visita|viaje|registro|informe|recorrido/i.test(n)) falta.push("informe")
  if (!/sinergy/i.test(n)) falta.push("empresa")
  if (!/\d{4}-\d{2}-\d{2}.*\d{4}-\d{2}-\d{2}/.test(n)) falta.push("periodo")
  if (/[^\w.-]/.test(n)) falta.push("caracteres raros")
  return falta.length ? `nombre sin ${falta.join(", ")}` : "nombre claro"
}

const abrirInforme = async (nombre) => {
  const tarjeta = p.locator("article, div").filter({ has: p.getByText(nombre, { exact: true }) }).filter({ has: p.getByRole("button", { name: "Ejecutar" }) }).last()
  await tarjeta.getByRole("button", { name: "Ejecutar" }).click()
  await p.getByText("EJECUTAR INFORME").waitFor({ timeout: 30000 })
}
const generar = async () => {
  const casillas = p.locator('[data-prueba="casilla-vehiculo"]')
  const elegidas = []
  if (await casillas.first().waitFor({ timeout: 15000 }).then(() => true).catch(() => false)) {
    const etiquetas = await p.locator('[data-prueba="fila-vehiculo"] td:nth-child(2) span:first-child').allInnerTexts()
    for (let i = 0; elegidas.length < 2 && i < etiquetas.length; i += 1) {
      const k = clave(etiquetas[i]); if (k.length < 4 || elegidas.includes(k)) continue
      await casillas.nth(i).check(); elegidas.push(k)
    }
  }
  const gen = p.locator('[data-prueba="generar"]').first()
  if (await gen.isDisabled()) return { elegidas, error: `Generar deshabilitado: ${(await p.locator("main, dialog, [role=dialog]").last().innerText()).match(/[^\n]*(?:no |sin |elegí|elige)[^\n]*/i)?.[0] || "?"}` }
  await gen.click()
  const t0 = Date.now()
  // La etiqueta de «Exportar PDF» MIENTRAS se genera.
  await p.waitForTimeout(400)
  const mientras = await p.evaluate(() => [...document.querySelectorAll("button")].filter((b) => /exportar (pdf|excel)|generando/i.test(b.innerText) && b.offsetParent).map((b) => `${b.innerText.trim()}${b.disabled ? " (deshab.)" : ""}`).join(", "))
  const ok = await p.waitForFunction(() => {
    const b = [...document.querySelectorAll("button")].find((x) => /^exportar (pdf|excel)$/i.test(x.innerText.trim()) && x.offsetParent !== null)
    return b && !b.disabled
  }, null, { timeout: 240000 }).then(() => true).catch(() => false)
  if (!ok) {
    await p.screenshot({ path: "/salida/relevar-no-termino.png" }).catch(() => {})
    const texto = (await p.locator('[data-prueba="dialogo-ejecutar"]').innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 500)
    return { elegidas, ok, mientras: `${mientras} · pantalla: ${texto}`, segundos: 0 }
  }
  return { elegidas, ok, mientras, segundos: Math.round((Date.now() - t0) / 1000) }
}
const bajar = async (nombreBoton, elegidas, { doble = false } = {}) => {
  const boton = p.getByRole("button", { name: new RegExp(`^${nombreBoton}$`, "i") }).first()
  if (!(await boton.isVisible().catch(() => false))) return "sin boton"
  descargas.length = 0
  if (doble) { await boton.dblclick().catch(() => {}) } else await boton.click()
  const t = Date.now()
  while (!descargas.length && Date.now() - t < 120000) await p.waitForTimeout(300)
  await p.waitForTimeout(doble ? 6000 : 500)
  if (!descargas.length) {
    const err = await p.locator('[data-prueba="error-de-descarga"]').innerText().catch(() => "")
    return `NO descargo${err ? `: «${err}»` : " y no dice nada"}`
  }
  const r = await examinar(descargas[0], elegidas)
  return `${doble ? `${descargas.length} archivo(s) con doble clic · ` : ""}${r.nombre} · ${r.abre}${r.trae ? ` · ${r.trae}` : ""} · ${nombreClaro(r.nombre)}`
}

// ── 1. Los 17 informes ─────────────────────────────────────────────────
await ir("informes")
await p.getByRole("button", { name: "Ejecutar" }).first().waitFor({ timeout: 30000 })
const TODOS = ["Kilometraje diario", "Kilometraje diario — informe profesional", "Excesos de velocidad",
  "Excesos de velocidad — informe profesional", "Horas de motor y ralentí", "Horas de motor y ralentí — informe profesional",
  "Consumo de combustible", "Consumo de combustible — informe profesional", "Temperatura de carga",
  "Temperatura de carga — informe profesional", "Registro de temperatura", "Eventos de reglas",
  "Eventos de reglas — informe profesional", "Visitas a geocercas", "Visitas a geocercas — informe profesional",
  "Viajes y detenciones", "Viajes y detenciones — informe profesional"]
const nombres = SOLO.length ? SOLO : TODOS
console.log(`informes en la biblioteca: ${nombres.length}`)
let primeroDelGrupo = true
for (const nombre of nombres) {
  try {
    await ir("informes"); await abrirInforme(nombre)
    if (primeroDelGrupo) {
      primeroDelGrupo = false
      const api = await (await p.request.get(`${BASE}/api/vehicle-groups?companyId=${EMPRESA}`)).json().catch(() => [])
      const enFiltro = await p.locator('[data-prueba="grupo-vehiculos"] option').allInnerTexts().catch(() => [])
      anota("Ejecutar informe", "filtro de grupos", `API ${api.length} grupos (${api.map((g) => g.name).join(", ") || "-"}); el filtro ofrece ${enFiltro.length}: ${enFiltro.join(", ")}`)
    }
    const g = await generar()
    if (g.error) { anota(nombre, "Generar", g.error); continue }
    if (!g.ok) { anota(nombre, "Generar", `no termino en 240 s (mientras: ${g.mientras})`); continue }
    anota(nombre, "mientras genera", `${g.mientras || "(sin botones)"} · tardo ${g.segundos} s`)
    const verPdf = p.getByRole("button", { name: /^PDF$/ })
    if (await verPdf.count()) { await verPdf.first().click(); await p.waitForTimeout(1500) }
    descargas.length = 0
    anota(nombre, "Exportar PDF", await bajar("Exportar PDF", g.elegidas))
    anota(nombre, "Exportar PDF x2", await bajar("Exportar PDF", g.elegidas, { doble: true }))
    const verExcel = p.getByRole("button", { name: /^Excel$/ })
    if (await verExcel.count()) { await verExcel.first().click(); await p.waitForTimeout(800) }
    anota(nombre, "Exportar Excel", await bajar("Exportar Excel", g.elegidas))
  } catch (e) { anota(nombre, "-", `fallo el recorrido: ${String(e.message).split("\n")[0]}`) }
}

// ── 2. Generados ───────────────────────────────────────────────────────
try {
  await ir("informes")
  await p.getByRole("button", { name: /Generados/ }).first().click()
  await p.waitForTimeout(2500)
  const corridas = p.locator('[data-prueba^="corrida-"]')
  const n = await corridas.count()
  anota("Generados", "lista", `${n} corridas`)
  for (let i = 0; i < Math.min(n, 3); i += 1) {
    const fila = corridas.nth(i)
    const titulo = (await fila.locator("td").first().innerText()).split("\n")[0]
    for (const b of ["PDF", "Excel"]) {
      const boton = fila.getByRole("button", { name: b, exact: true })
      if (!(await boton.count())) { anota(`Generados «${titulo}»`, b, "sin boton"); continue }
      descargas.length = 0
      await boton.click()
      const t = Date.now(); while (!descargas.length && Date.now() - t < 60000) await p.waitForTimeout(300)
      if (!descargas.length) { anota(`Generados «${titulo}»`, b, `NO descargo: ${await p.locator("p.text-\\[\\#b32e2e\\]").innerText().catch(() => "sin mensaje")}`); continue }
      const r = await examinar(descargas[0], [])
      anota(`Generados «${titulo}»`, b, `${r.nombre} · ${r.abre} · ${nombreClaro(r.nombre)}`)
    }
    // Doble clic en PDF
    const boton = fila.getByRole("button", { name: "PDF", exact: true })
    if (await boton.count()) {
      descargas.length = 0; await boton.dblclick(); await p.waitForTimeout(6000)
      anota(`Generados «${titulo}»`, "PDF x2", `${descargas.length} archivo(s)`)
    }
  }
} catch (e) { anota("Generados", "-", `fallo: ${String(e.message).split("\n")[0]}`) }

// ── 3. La solapa Informes de Flota ─────────────────────────────────────
try {
  await ir("activos")
  await p.locator("main button", { hasText: "Informes" }).first().click()
  await p.waitForTimeout(2000)
  await abrirInforme("Kilometraje diario")
  const g = await generar()
  if (g.ok) {
    anota("Flota › Informes · Kilometraje diario", "Exportar PDF", await bajar("Exportar PDF", g.elegidas))
    const verExcel = p.getByRole("button", { name: /^Excel$/ })
    if (await verExcel.count()) { await verExcel.first().click(); await p.waitForTimeout(800) }
    anota("Flota › Informes · Kilometraje diario", "Exportar Excel", await bajar("Exportar Excel", g.elegidas))
  } else anota("Flota › Informes", "Generar", g.error || "no termino")
} catch (e) { anota("Flota › Informes", "-", `fallo: ${String(e.message).split("\n")[0]}`) }

fs.writeFileSync("/salida/relevamiento.json", JSON.stringify(filas, null, 1))
await nav.close()
console.log("  FIN relevamiento")
