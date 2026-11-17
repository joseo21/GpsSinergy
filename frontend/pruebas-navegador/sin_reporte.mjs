/*
 * SIN REPORTE: LA PANTALLA DE SEBASTIAN CON NUESTROS DATOS (17-11-2026; era
 * la vista previa y reemplazo a la pantalla anterior ese mismo dia).
 *
 * Su pantalla copiada tal cual (`views/UnreportedView.vue` y sus
 * componentes), con la fuente de datos cambiada a nuestra API. Lo que se
 * mide es lo que el cambio de fuente puede romper:
 *
 *   la ruta       `/app/<empresa>/offline` dibuja, con la
 *                 empresa sin prefijo doble
 *   los equipos   los que la API dice sin reportar mas del umbral (6 h por
 *                 defecto) estan; los de menos, no
 *   lo vacio      sin consultas registradas: «Pendiente de confirmar» y
 *                 nada inventado
 *   el modal      «Revisar equipo» abre, con el diagnostico de la ultima
 *                 lectura, y «Registrar consulta» esta deshabilitado
 *   el historial  sale de /api/offline/historial: los equipos con
 *                 desconexiones terminadas, y «Ver desconexiones»
 *   y nada escribe
 *
 *     SPEC=sin_reporte.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { SIN_REPORTE, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/sin_reporte"
mkdirSync(SALIDA, { recursive: true })

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const errores = []
const escrituras = []
const empresas = new Set()
p.on("pageerror", (e) => errores.push(String(e)))
p.on("console", (m) => {
  if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errores.push(`consola: ${m.text()}`)
})
await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
await ctx.route("**/api/**", (r) => {
  const q = r.request()
  const url = q.url()
  if (q.method() !== "GET" && !/auth\//.test(url)) escrituras.push(`${q.method()} ${new URL(url).pathname}`)
  if (/\/api\/offline/.test(url)) {
    if (!/resumen=1/.test(url)) empresas.add(new URL(url).searchParams.get("companyId"))
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(SIN_REPORTE(url)) })
  }
  return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(url, q.postData())) })
})

const filas = () => p.locator(".equipment-table-body article")

await p.goto(`${BASE}/app/company-001/offline`, { waitUntil: "networkidle" })
await filas().first().waitFor({ timeout: 15000 })
await p.waitForTimeout(800)

assert.deepEqual([...empresas], ["company-001"], "la empresa viaja sin prefijo doble")
const texto = await p.innerText(".unreported-workspace")
// Los 12 que reportaron alguna vez estan callados mas de 6 h respecto del
// reloj de hoy (los datos son del 11-11) y los 2 que nunca reportaron
// tambien cuentan: son 14.
assert.match(texto, /14 equipos|de 14/i, "los 14 equipos de la API")
assert.match(texto, /Furgón reparto 053/, "primero el que lleva más tiempo callado, como ordena el diseño")
assert.match(texto, /Pendiente de confirmar|Sin consulta/i, "lo no registrado dice que no hay nada")
assert.doesNotMatch(texto, /Grúa 7/, "la grúa no está sin reportar hoy: no va en esta solapa")
await p.screenshot({ path: `${SALIDA}/1440-ahora.png` })
console.log("  la lista sale de /api/offline")

// ── Revisar equipo ────────────────────────────────────────────────────
await p.getByRole("button", { name: "Revisar equipo" }).first().click()
const dialogo = p.locator("dialog[open]")
await dialogo.waitFor({ timeout: 5000 })
const registrar = dialogo.getByRole("button", { name: "Registrar consulta" })
assert.ok(await registrar.isDisabled(), "registrar consulta está deshabilitado")
assert.match(await registrar.getAttribute("title"), /Integración pendiente/)
const modal = await dialogo.innerText()
assert.doesNotMatch(modal, /[ap]\.\s*m\./i, "la hora va en 24 h, como el resto de la plataforma")
assert.match(modal, /\d{2}-\d{2}-\d{2}, \d{2}:\d{2}/, "la última evidencia con hora de 24 h")
await p.screenshot({ path: `${SALIDA}/1440-revisar.png` })
await dialogo.getByRole("button", { name: "Cerrar" }).last().click()
console.log("  Revisar equipo abre y no deja registrar")

// ── el historial ──────────────────────────────────────────────────────
await p.getByRole("button", { name: /Historial de desconexiones/ }).click()
await p.waitForTimeout(600)
const historial = await p.innerText(".unreported-workspace")
for (const nombre of ["Camión 210", "Bus 4", "Rampla 329", "Grúa 7"])
  assert.match(historial, new RegExp(nombre), `el historial trae ${nombre}`)
await p.screenshot({ path: `${SALIDA}/1440-historial.png` })
await p.getByRole("button", { name: "Ver desconexiones" }).first().click()
await p.waitForTimeout(400)
assert.doesNotMatch(await p.innerText(".unreported-workspace"), /[ap]\.\s*m\./i, "el detalle en 24 h")
await p.screenshot({ path: `${SALIDA}/1440-desconexiones.png` })
console.log("  el historial sale de /api/offline/historial")

// ── teléfono ──────────────────────────────────────────────────────────
await p.setViewportSize({ width: 390, height: 844 })
// La segunda navegacion a veces la corta Firefox (NS_BINDING_ABORTED, el
// mismo corte intermitente de `previa.mjs`): se reintenta una vez.
await p.goto(`${BASE}/app/company-001/offline`, { waitUntil: "networkidle" })
  .catch(() => p.goto(`${BASE}/app/company-001/offline`, { waitUntil: "networkidle" }))
await filas().first().waitFor({ timeout: 15000 })
await p.screenshot({ path: `${SALIDA}/390-ahora.png`, fullPage: true })

assert.deepEqual(escrituras, [], "la pantalla solo lee")
assert.deepEqual(errores, [], "sin errores en la consola")
console.log("  nada escribe, sin errores")
await nav.close()
console.log("OK sin_reporte")
