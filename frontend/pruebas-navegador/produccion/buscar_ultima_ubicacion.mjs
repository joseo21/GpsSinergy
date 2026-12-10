/*
 * DONDE APARECE «Ultima ubicacion registrada de …» (10-12-2026), de solo
 * lectura: la API llena `direccion` de /api/assets con ese texto cuando no
 * tiene la direccion, y ninguna pantalla deberia mostrarlo.
 *
 *     GUION=buscar_ultima_ubicacion.mjs ./pruebas-navegador/produccion/verificar.sh
 */
import { strict as assert } from "node:assert"
import { readFileSync } from "node:fs"
import { firefox } from "playwright"
import { leerXlsx } from "./leerXlsx.mjs"

const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const EXIGIR = process.env.EXIGIR !== "0"
const TEXTO = /[UÚ]ltima ubicaci[oó]n registrada/i
const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
await ctx.route("**/api/**", (r) => (r.request().method() !== "GET" && !/auth\/(login|refresh|logout)|geocode\/lookup$/.test(r.request().url()) ? r.abort() : r.continue()))
const p = await ctx.newPage()
await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" })
await p.fill("input[autocomplete='username']", process.env.VERIFICADOR_USUARIO)
await p.fill("input[autocomplete='current-password']", process.env.VERIFICADOR_CLAVE)
await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }), p.click("button[type='submit']")])
await p.waitForLoadState("networkidle").catch(() => {})
const ir = async (ruta) => {
  for (let i = 0; i < 3; i += 1) { try { await p.goto(`${BASE}/app/company-001/${ruta}`, { waitUntil: "networkidle", timeout: 60000 }); break } catch { await p.waitForTimeout(1500) } }
  await p.waitForTimeout(4000)
}
const hallazgos = []
const mirar = async (donde) => {
  const t = await p.evaluate(() => document.body.innerText)
  const n = (t.match(/[UÚ]ltima ubicaci[oó]n registrada[^\n]*/gi) || [])
  console.log(`  ${donde}: ${n.length ? `${n.length} veces · «${n[0].slice(0, 70)}»` : "no aparece"}`)
  if (n.length) hallazgos.push(`${donde}: ${n.length}`)
}
await ir("activos"); await mirar("Flota · tabla")
// Los globos del mapa: pasar sobre unos marcadores.
const marcadores = p.locator(".leaflet-marker-icon")
let enGlobos = 0
for (let i = 0; i < Math.min(8, await marcadores.count()); i += 1) {
  await marcadores.nth(i).hover({ force: true }).catch(() => {})
  await p.waitForTimeout(500)
  const g = await p.evaluate(() => [...document.querySelectorAll(".leaflet-tooltip, .leaflet-popup")].map((e) => e.innerText).join("\n"))
  if (TEXTO.test(g)) enGlobos += 1
}
console.log(`  Flota · globos del mapa (8 marcadores): ${enGlobos ? `${enGlobos} con el texto` : "no aparece"}`)
if (enGlobos) hallazgos.push(`Flota · globos del mapa: ${enGlobos} de 8`)
// El detalle de un vehiculo (clic en la fila) y el terminal.
await p.locator("tbody tr[data-activo-id]").first().click().catch(() => {})
await p.waitForTimeout(2500); await mirar("Flota · vehiculo elegido (tarjeta y detalle)")
await ir("offline"); await mirar("Sin reporte")
await ir("activos?ver=itinerario"); await mirar("Itinerarios")
await ir("mantenciones"); await mirar("Mantenciones")
await ir("conductores"); await mirar("Conductores")
// Informes: el cuadro y el Excel de dos informes.
for (const nombre of ["Kilometraje diario", "Viajes y detenciones"]) {
  await ir("informes")
  await p.locator("article, div").filter({ has: p.getByText(nombre, { exact: true }) }).filter({ has: p.getByRole("button", { name: "Ejecutar" }) }).last().getByRole("button", { name: "Ejecutar" }).click()
  await p.locator('[data-prueba="dialogo-ejecutar"]').waitFor({ timeout: 30000 })
  await p.waitForTimeout(2500)
  await mirar(`Informes · «${nombre}» (columna Lugar)`)
  await p.locator('[data-prueba="generar"]').click()
  await p.waitForFunction(() => { const b = [...document.querySelectorAll("button")].find((x) => /^exportar excel$/i.test(x.innerText.trim())); return b && !b.disabled && b.offsetParent !== null }, null, { timeout: 180000 })
  const src = await p.$eval('iframe[title="Vista previa del PDF"]', (f) => f.getAttribute("src")).catch(() => "")
  const pdf = src ? Buffer.from(await p.evaluate(async (u) => [...new Uint8Array(await (await fetch(u.split("#")[0])).arrayBuffer())], src)).toString("latin1") : ""
  const espera = p.waitForEvent("download", { timeout: 120000 })
  await p.getByRole("button", { name: "Exportar Excel" }).click()
  const d = await espera
  const xls = Object.values(leerXlsx(readFileSync(await d.path())).hojas).flat(2).join("\n")
  const enPdf = /ltima ubicaci/i.test(pdf), enXls = TEXTO.test(xls)
  console.log(`  Informes · «${nombre}» PDF: ${enPdf ? "APARECE" : "no aparece"} · Excel: ${enXls ? "APARECE" : "no aparece"}`)
  if (enPdf || enXls) hallazgos.push(`Informes · ${nombre} archivo`)
}
await nav.close()
console.log(hallazgos.length ? `  APARECE EN: ${hallazgos.join(" ; ")}` : "  OK: no aparece en ninguna")
if (EXIGIR) assert.deepEqual(hallazgos, [], "«Ultima ubicacion registrada» no se muestra en ninguna pantalla")
