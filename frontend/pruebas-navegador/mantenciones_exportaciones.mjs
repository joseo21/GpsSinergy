/*
 * MANTENCIONES, ETAPA 6 (24-11-2026): LO QUE SE EXPORTA ES LO QUE SE VE.
 *
 * Sobre la flota simulada de datosMantenciones.mjs (planes por km, horas y
 * fecha; OT abierta y cerrada con costos y evidencia), en su pantalla:
 *
 *   1 · Flota -> Exportar -> Excel: cada plan de la pantalla (vehiculo,
 *       mantencion, criterio, ultima ejecucion, proximo vencimiento,
 *       restante, estado) esta en la hoja «Planes» con los MISMOS textos, y
 *       la lectura de cada vehiculo en «Vehiculos»
 *   2 · lo mismo en PDF (sobre el texto del documento)
 *   3 · Ordenes -> Historial -> una OT cerrada -> «Exportar OT»: el PDF lleva
 *       el numero, quien cerro, la lectura, los costos y el historial
 *   4 · Analisis -> Exportar: el Excel (resumen, por vehiculo, por mes y composicion) trae las filas del ranking de costos
 *
 * No escribe nada: la API simulada anota cualquier escritura y la prueba
 * exige cero.
 *
 *     SPEC=mantenciones_exportaciones.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { firefox } from "playwright"

import { instalarApiDeMantenciones } from "./datosMantenciones.mjs"
import { leerXlsx } from "./leerXlsx.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/mantenciones-exportaciones"
mkdirSync(SALIDA, { recursive: true })

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
const p = await ctx.newPage()
const errores = []
p.on("pageerror", (e) => errores.push(String(e)))
const { escrituras } = await instalarApiDeMantenciones(ctx, BASE)
const esperar = (ms = 800) => p.waitForTimeout(ms)
const limpio = (t) => String(t ?? "").replace(/\s+/g, " ").trim()
const descargar = async (accion, nombre) => {
  const [d] = await Promise.all([p.waitForEvent("download", { timeout: 60000 }), accion()])
  const bytes = readFileSync(await d.path())
  writeFileSync(`${SALIDA}/${nombre || d.suggestedFilename()}`, bytes)
  return { nombre: d.suggestedFilename(), bytes }
}
// El texto de un PDF de jsPDF va sin comprimir: las cadenas se leen en latin1.
const textoDePdf = (bytes) => [...Buffer.from(bytes).toString("latin1").matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g)]
  .map((m) => m[1].replace(/\\(.)/g, "$1")).join(" ")

const go = () => p.goto(`${BASE}/app/company-001/mantenciones`, { waitUntil: "networkidle" })
await go().catch(go)
await p.locator(".maintenance-navigation-bar").waitFor({ timeout: 20000 })
await esperar(1500)

// ── 1 · Lo que muestra la pantalla ─────────────────────────────────
const VEHICULOS = ["BHVR49 - 25 - TF", "KXSG70 - 31 - TF"]
// Se abre UN vehiculo a la vez (su lista es un acordeon): se leen de a uno.
const leerPlanes = () => p.evaluate(() => {
  const filas = []
  for (const tabla of document.querySelectorAll("table table")) {
    // textContent y no innerText: las mayusculas las pone el CSS.
    const cab = [...tabla.querySelectorAll("thead th")].map((th) => th.textContent.replace(/\s+/g, " ").trim().toLowerCase())
    if (!cab.some((c) => c.includes("restante"))) continue
    for (const tr of tabla.querySelectorAll("tbody tr")) {
      const celdas = [...tr.children].map((td) => td.textContent.replace(/\s+/g, " ").trim())
      if (celdas.length < 5 || celdas[0].toLowerCase() === cab[0]) continue
      const fila = {}
      cab.forEach((c, i) => { fila[c] = celdas[i] })
      filas.push(fila)
    }
  }
  return filas
})
const pantalla = []
for (const v of VEHICULOS) {
  await p.locator("tr", { hasText: v }).getByRole("button", { name: /Ver planes/ }).first().click()
  await esperar(700)
  pantalla.push(...(await leerPlanes()).map((f) => ({ ...f, vehiculo: v })))
}
assert.ok(pantalla.length >= 3, `la pantalla muestra los planes (${pantalla.length}): ${JSON.stringify(pantalla)}`)
const clave = (k) => Object.keys(pantalla[0]).find((c) => c.includes(k))
const K = { nombre: clave("mantenc"), criterio: clave("criterio"), ultima: clave("ultima") || clave("últim"),
  proximo: clave("proximo") || clave("próximo"), restante: clave("restante"), estado: clave("estado") }
console.log(`  pantalla: ${pantalla.length} planes · columnas ${JSON.stringify(K)}`)
const lecturas = await p.evaluate((vs) => Object.fromEntries(vs.map((v) => {
  const tr = [...document.querySelectorAll("tr[data-vehicle-id]")].find((t) => t.innerText.includes(v))
  // La LECTURA ACTUAL es la ultima columna con km (antes va la de la mantencion prioritaria).
  return [v, ([...(tr?.innerText || "").matchAll(/([\d.]+(?:,\d+)?) km/g)].at(-1) || [])[1] || null]
})), VEHICULOS)

// ── 2 · Excel de la flota ──────────────────────────────────────────
const abrirExportacion = async () => {
  await p.locator(".maintenance-context-toolbar").getByRole("button", { name: "Exportar", exact: true }).click()
  await esperar()
  const dialogo = p.locator("dialog.fleet-export-dialog")
  await dialogo.waitFor({ state: "visible" })
  if (!(await dialogo.locator("thead input[type=checkbox]").isChecked())) await dialogo.locator("thead input[type=checkbox]").check()
  return dialogo
}
let dialogo = await abrirExportacion()
await dialogo.locator("footer select").selectOption("excel")
const excel = await descargar(() => dialogo.getByRole("button", { name: /^Descargar$/ }).click(), "flota.xlsx")
const { hojas } = leerXlsx(excel.bytes)
assert.ok(hojas.Planes && hojas.Vehiculos, `hojas ${Object.keys(hojas)}`)
const [cabP, ...filasP] = hojas.Planes
const col = (n) => cabP.indexOf(n)
for (const f of pantalla) {
  const fila = filasP.find((r) => limpio(r[col("Mantencion")]) === f[K.nombre] && limpio(r[col("Activo")]).includes(f.vehiculo.split(" - ")[0]))
  assert.ok(fila, `el plan «${f[K.nombre]}» de la pantalla esta en el Excel`)
}
for (const f of pantalla) {
  const filas = filasP.filter((r) => limpio(r[col("Mantencion")]) === f[K.nombre] && limpio(r[col("Activo")]).includes(f.vehiculo.split(" - ")[0]))
  const coincide = filas.some((r) => limpio(r[col("Proximo vencimiento")]) === f[K.proximo] && limpio(r[col("Restante")]) === f[K.restante]
    && limpio(r[col("Estado")]) === f[K.estado].replace(/^[●•]\s*/, "") && limpio(r[col("Criterio")]) === f[K.criterio])
  assert.ok(coincide, `«${f[K.nombre]}»: el Excel dice lo mismo que la pantalla (pantalla ${JSON.stringify(f)}; excel ${JSON.stringify(filas.map((r) => [r[col("Criterio")], r[col("Proximo vencimiento")], r[col("Restante")], r[col("Estado")]]))})`)
}
assert.equal(filasP.filter((r) => r.length).length, pantalla.length, "ni un plan de mas ni de menos")
const [cabV, ...filasV] = hojas.Vehiculos
for (const v of VEHICULOS) {
  const fila = filasV.find((r) => limpio(r[cabV.indexOf("Activo")]).includes(v.split(" - ")[0]))
  assert.ok(fila, `${v} en «Vehiculos»`)
  const enExcel = Number(fila[cabV.indexOf("Lectura actual (km)")])
  const enPantalla = Number(String(lecturas[v]).replace(/\./g, "").replace(",", "."))
  assert.ok(Math.abs(enExcel - enPantalla) < 1, `${v}: la lectura del Excel (${enExcel}) es la de la pantalla (${lecturas[v]})`)
}
console.log(`  Excel de la flota: ${filasP.length} planes y ${filasV.length} vehiculos, iguales a la pantalla`)

// ── 3 · PDF de la flota ────────────────────────────────────────────
dialogo = await abrirExportacion()
await dialogo.locator("footer select").selectOption("pdf")
const pdf = await descargar(() => dialogo.getByRole("button", { name: /^Descargar$/ }).click(), "flota.pdf")
assert.equal(pdf.bytes.subarray(0, 5).toString(), "%PDF-")
const tPdf = textoDePdf(pdf.bytes)
for (const f of pantalla) {
  for (const k of ["nombre", "proximo", "restante"]) {
    assert.ok(tPdf.includes(f[K[k]]), `el PDF de la flota trae «${f[K[k]]}» (${k} de ${f[K.nombre]})`)
  }
}
console.log(`  PDF de la flota: ${pdf.bytes.length} bytes, con cada plan, su proximo vencimiento y lo que resta`)

// ── 4 · PDF de una OT cerrada ──────────────────────────────────────
await p.locator(".maintenance-module-nav button", { hasText: /rdenes/ }).click()
await esperar()
await p.getByRole("button", { name: /^Historial$/ }).first().click()
await esperar()
const filaOT = p.locator("tr", { hasText: "OT-11" }).first()
const enLista = limpio(await filaOT.innerText())
await filaOT.getByRole("button", { name: "Ver OT" }).click()
await esperar()
const ot = await descargar(() => p.getByRole("button", { name: /^Exportar OT$/ }).click(), "ot-11.pdf")
const tOT = textoDePdf(ot.bytes)
// La hora en 24 h y de Chile (18:30 UTC = 15:30), un DIA sin hora, y la
// lectura con punto de miles: el PDF decia «6:30:00 p. m.», «25-11-2026,
// 12:00:00 a. m.» y «150000» (24-11-2026).
for (const t of ["OT-11", "Pedro Soto", "Cambio de aceite", "150.000", "$ 35.000", "$ 50.000", "$ 85.000", "21-11-2026 15:30", "25-11-2026", "Sin observaciones"]) {
  assert.ok(tOT.includes(t), `el PDF de la OT trae «${t}»: ${tOT.slice(0, 1500)}`)
}
for (const t of ["a. m.", "p. m.", "Cierre completado sin observaciones", "Total estimado", "Estado actualizado"]) {
  assert.ok(!tOT.includes(t), `el PDF de la OT no puede traer «${t}»`)
}
console.log(`  PDF de la OT-11: ${ot.bytes.length} bytes · en la lista: «${enLista.slice(0, 90)}»`)
// Se cierra la ventana de la OT con su boton (Escape no la cierra en todas).
const cerrarOT = p.locator(".maintenance-modal, [role='dialog'], dialog[open]").last().getByRole("button", { name: /^(Cerrar|Volver)$/ }).last()
if (await cerrarOT.count()) await cerrarOT.click().catch(() => {})
else await p.keyboard.press("Escape")
await esperar()
await p.screenshot({ path: `${SALIDA}/despues-de-la-ot.png` })

// ── 4b · El historial completo de un vehiculo, en Excel y en PDF ───
await p.locator(".maintenance-module-nav button", { hasText: /rdenes/ }).click()
await esperar()
await p.getByRole("button", { name: /^Historial$/ }).first().click()
await esperar()
const exportarXlsx = p.locator('[data-prueba="exportar-historial-excel"]')
// SIN ELEGIR UN ACTIVO, EL DE TODA LA FLOTA (28-12-2026, orders-1): antes
// quedaba deshabilitado. La segunda columna dice el vehiculo.
assert.ok(!(await exportarXlsx.isDisabled()), "sin elegir un activo, el boton del historial exporta la flota")
assert.match(await exportarXlsx.getAttribute("title"), /toda la flota/, "y lo dice")
const xf = await descargar(() => exportarXlsx.click(), "historial-flota.xlsx")
const hojaF = leerXlsx(xf.bytes).hojas.Historial
const cabF = hojaF.findIndex((r) => r.includes("OT"))
const filaF = hojaF.find((r) => r[hojaF[cabF].indexOf("OT")] === "OT-11")
assert.ok(hojaF[cabF].includes("Vehículo · Mantención") && filaF && /BHVR49/.test(filaF[hojaF[cabF].indexOf("Vehículo · Mantención")]),
  `el de la flota trae la OT-11 con su vehiculo: ${JSON.stringify(filaF)}`)
assert.ok(hojaF.some((r) => r.some((c) => /Toda la flota/.test(String(c)))), "y dice «Toda la flota»")
const pf = await descargar(() => p.locator('[data-prueba="exportar-historial-pdf"]').click(), "historial-flota.pdf")
assert.ok(textoDePdf(pf.bytes).includes("HISTORIAL DE MANTENCIONES DE LA FLOTA"), "el PDF de la flota se titula asi")
console.log("  historial de la flota: Excel y PDF, con el vehiculo en cada fila")
await p.locator(".orders-filters select").first().selectOption("BHVR49 - 25 - TF")
await esperar()
const filaHist = limpio(await p.locator("tr", { hasText: "OT-11" }).first().innerText())
const xh = await descargar(() => exportarXlsx.click(), "historial.xlsx")
const hojaH = leerXlsx(xh.bytes).hojas.Historial
const cabH = hojaH.findIndex((r) => r.includes("OT"))
const colH = (n) => hojaH[cabH].indexOf(n)
const filaX = hojaH.find((r) => r[colH("OT")] === "OT-11")
assert.ok(filaX, "la OT-11 esta en el Excel del historial")
for (const [col, esperado] of [["Fecha de cierre", "21-11-2026 15:30"], ["Lectura de cierre", "150.000 km"], ["Costo real", "85000"],
  ["Responsable", "Pedro Soto"], ["Estado", "Finalizada"]]) {
  assert.equal(limpio(filaX[colH(col)]), esperado, `historial en Excel: «${col}» (fila ${JSON.stringify(filaX)})`)
}
assert.ok(filaHist.includes("21-11-2026") && filaHist.includes("85.000"), `y la pantalla dice lo mismo (${filaHist})`)
const ph = await descargar(() => p.locator('[data-prueba="exportar-historial-pdf"]').click(), "historial.pdf")
const tPh = textoDePdf(ph.bytes)
for (const t of ["OT-11", "21-11-2026 15:30", "150.000 km", "$ 85.000", "Finalizada", "BHVR49 - 25 - TF"]) {
  assert.ok(tPh.includes(t), `el PDF del historial trae «${t}»: ${tPh.slice(0, 800)}`)
}
for (const t of ["a. m.", "p. m.", "150000"]) assert.ok(!tPh.includes(t), `el PDF del historial no trae «${t}»`)
console.log(`  historial de BHVR49: Excel y PDF con la OT-11 como en la pantalla`)

// ── 5 · CSV del analisis de costos ─────────────────────────────────
await p.locator(".maintenance-module-nav button", { hasText: /nalisis/ }).click()
await esperar(1500)
await p.screenshot({ path: `${SALIDA}/analisis.png` })

const ranking = await p.evaluate(() => [...document.querySelectorAll(".cost-ranking-wrap tbody tr")]
  .map((tr) => [...tr.children].map((td) => td.innerText.replace(/\s+/g, " ").trim())))
const xa = await descargar(() => p.locator(".maintenance-context-toolbar").getByRole("button", { name: "Exportar", exact: true }).click(), "analisis.xlsx")
assert.match(xa.nombre, /^Analisis-de-mantenciones_.*\.xlsx$/, `nombre del Excel: ${xa.nombre}`)
const libroA = leerXlsx(xa.bytes).hojas
assert.deepEqual(Object.keys(libroA), ["Resumen", "Por vehículo", "Por tipo", "Por mes", "Composición"], `hojas: ${Object.keys(libroA)}`)
const porVehiculo = libroA["Por vehículo"]
for (const fila of ranking.filter((r) => r.length > 3)) {
  const enXlsx = porVehiculo.find((l) => l[0] === fila[1])
  assert.ok(enXlsx, `«${fila[1]}» del ranking esta en el Excel`)
  assert.equal(Number(enXlsx[3]), Number(fila[4]), `${fila[1]}: las OT finalizadas del Excel son las de la pantalla`)
}
const lineas = porVehiculo
console.log(`  Excel del análisis: 5 hojas, ${lineas.length - 4} vehículos para ${ranking.length} de la pantalla`)

assert.deepEqual(escrituras, [], "exportar no escribe nada")
assert.deepEqual(errores, [], `sin errores de pagina: ${errores.join(" | ")}`)
await nav.close()
console.log("OK mantenciones_exportaciones")
