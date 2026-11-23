/*
 * MANTENCIONES, ETAPA 4 (23-11-2026): sus ORDENES DE TRABAJO guardando en
 * la API.
 *
 * Contra una API simulada CON ESTADO que anota cada escritura, se exige que
 * cada accion de su pantalla llegue a la API como UN cambio con su version:
 *
 *   iniciar, poner en espera (con motivo), reanudar, deshacer el inicio,
 *   editar la planificacion, anular (con motivo), crear desde la flota (con
 *   lo escrito y nada inventado) y eliminar una sin uso
 *
 * y que lo que todavia no se conecta --cerrar y costos, etapa 5-- se vea
 * DESHABILITADO con su motivo. Si otra persona cambio la OT (409), la
 * pantalla lo dice.
 *
 *     SPEC=mantenciones_ordenes.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/mantenciones-ordenes"
mkdirSync(SALIDA, { recursive: true })

const ESTADOS = { programada: 1, "en-proceso": 1, "en-espera": 1 }
const plan = (id, asset, nombre, extra) => ({
  id, assetId: asset, assetName: asset === "asset-1" ? "BHVR49 - 25 - TF" : "KXSG70 - 31 - TF", assetPatente: "",
  typeId: "cambio-aceite", name: nombre, criterion: "odometro", interval: 10000, warning: 1000, baseValue: 140000,
  baseDate: "2026-09-01T15:00:00+00:00", baseManual: false, notes: "", readingOrigin: "equipo", planReading: 155000,
  cycle: 1, version: 1, status: "vencida", ...extra,
})
const orden = (id, numero, asset, planId, estado, extra = {}) => ({
  id, number: numero, assetId: asset, assetName: "KXSG70 - 31 - TF", assetPatente: "", planId, title: `Trabajo ${numero}`,
  description: "", status: estado, priority: "media", assignedTo: "Pedro Soto", workshop: "Taller Norte",
  scheduledFor: "2026-11-25", startedAt: estado === "en-proceso" ? "2026-11-23T12:00:00+00:00" : null, closedAt: null,
  notes: "", total: 0, itemCount: 0, createdAt: "2026-11-22T12:00:00+00:00", dueDate: "2026-11-28", scheduledTime: null,
  waitingReason: "", version: 3, cancellationReason: "", estimatedLabor: null, estimatedParts: null, estimatedOther: null,
  history: [{ action: "creada", detail: "", at: "2026-11-22T12:00:00+00:00", by: "Ana Rojas" }], ...extra,
})
const estado = {
  tipos: [{ id: "cambio-aceite", name: "Cambio de aceite y filtros", criterion: "odometro", interval: 10000, warning: 1000,
    companyId: null, system: true, version: 1, copyOf: null, customOrder: 1 }],
  planes: [plan("71", "asset-1", "Cambio de aceite y filtros"), plan("72", "asset-2", "Cambio de aceite y filtros"),
    plan("73", "asset-2", "Revision de frenos", { typeId: "cambio-aceite" })],
  ordenes: [orden("41", 12, "asset-2", "72", "programada"), orden("42", 13, "asset-2", "73", "en-proceso")],
}
const escrituras = []
let conflictoEnElProximoPatch = false

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const errores = []
p.on("pageerror", (e) => errores.push(String(e)))
const avisosDeIds = []
p.on("console", (m) => { if (m.text().includes("[ids]")) avisosDeIds.push(m.text()) })
await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
await ctx.route("**/api/**", async (r) => {
  const q = r.request()
  const url = new URL(q.url())
  const ruta = url.pathname
  const metodo = q.method()
  const json = (c, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(c) })
  const cuerpo = () => JSON.parse(q.postData() || "{}")
  if (metodo !== "GET" && !/auth\//.test(ruta)) escrituras.push({ metodo, ruta: ruta + url.search, cuerpo: q.postData() ? cuerpo() : null })

  if (ruta === "/api/assets") {
    return json(para(q.url(), q.postData()).map((a) => ({ ...a, id: `asset-${a.id}`, dbId: Number(a.id), applicationId: "app-001",
      vehiculo: a.id === "1" ? "BHVR49 - 25 - TF" : "KXSG70 - 31 - TF", patente: null, assetType: "truck" })))
  }
  if (ruta === "/api/maintenance-plan-types") return json(estado.tipos)
  if (ruta === "/api/maintenance-plans" && metodo === "GET") return json(estado.planes)
  if (ruta === "/api/maintenance-work-orders" && metodo === "GET") return json(estado.ordenes)
  if (ruta === "/api/maintenance-work-orders" && metodo === "POST") {
    const c = cuerpo()
    const ya = estado.ordenes.find((o) => o.clientKey === c.clientKey)
    if (ya) return json(ya)
    const n = orden(String(50 + estado.ordenes.length), 20 + estado.ordenes.length, `asset-${c.assetId}`, c.planId, "programada", {
      title: c.title, assignedTo: c.assignedTo, workshop: c.workshop, priority: c.priority, scheduledFor: c.scheduledFor,
      dueDate: c.dueDate, estimatedLabor: c.estimatedLabor, clientKey: c.clientKey, version: 1,
      history: [{ action: "creada", detail: "", at: new Date().toISOString(), by: "Plataforma" }] })
    estado.ordenes.unshift(n)
    return json(n, 201)
  }
  const m = ruta.match(/^\/api\/maintenance-work-orders\/([^/]+)$/)
  if (m) {
    const o = estado.ordenes.find((x) => x.id === m[1])
    if (metodo === "DELETE") {
      estado.ordenes = estado.ordenes.filter((x) => x.id !== m[1])
      return r.fulfill({ status: 204, body: "" })
    }
    if (conflictoEnElProximoPatch) {
      conflictoEnElProximoPatch = false
      return json({ detail: "Otra persona cambió esta orden mientras la editabas. Recarga para ver la versión actual." }, 409)
    }
    const c = cuerpo()
    const accion = { "en-proceso": o.status === "en-espera" ? "reanudada" : "iniciada", "en-espera": "en_espera",
      programada: "inicio_deshecho", cancelada: "anulada" }[c.status]
    for (const [k, v] of Object.entries(c)) if (k !== "version" && k !== "status") o[k] = v
    if (c.status) {
      o.status = c.status
      if (c.status === "en-proceso") o.startedAt = o.startedAt || new Date().toISOString()
      if (c.status === "programada") o.startedAt = null
      if (c.status !== "en-espera") o.waitingReason = ""
      if (c.status === "cancelada") o.closedAt = new Date().toISOString()
      o.history.push({ action: accion, detail: c.waitingReason || c.cancellationReason || "", at: new Date().toISOString(), by: "Plataforma" })
    }
    if (Object.keys(c).some((k) => !["version", "status", "waitingReason", "cancellationReason"].includes(k))) {
      o.history.push({ action: "planificacion", detail: "assignedTo", at: new Date().toISOString(), by: "Plataforma" })
    }
    o.version += 1
    return json(o)
  }
  return json(para(q.url(), q.postData()))
})

const ir = async (url) => {
  const go = () => p.goto(`${BASE}${url}`, { waitUntil: "networkidle" })
  await go().catch(go)
  await p.waitForTimeout(1500)
}
const captura = (n) => p.screenshot({ path: `${SALIDA}/${n}.png` })
const ultima = () => escrituras.at(-1)
const cuantas = () => escrituras.length
const ot = (id) => estado.ordenes.find((o) => o.id === id)
const modal = () => p.locator(".maintenance-modal, [role='dialog']").last()
const boton = (nombre) => p.getByRole("button", { name: nombre, exact: true })
const esperar = (ms = 900) => p.waitForTimeout(ms)

await ir("/app/company-001/mantenciones-previa")
await p.locator(".maintenance-navigation-bar").waitFor({ timeout: 20000 })
await p.locator(".maintenance-module-nav button", { hasText: /rdenes/ }).click()
await esperar()
await captura("1-ordenes")

// ── 1 · Cerrar todavia no: deshabilitado con su motivo ─────────────
const cerrar = p.locator('[data-prueba="accion-ot-OT-13"]')
assert.equal((await cerrar.innerText()).trim(), "Cerrar OT")
assert.ok(await cerrar.isDisabled(), "«Cerrar OT» deshabilitado")
assert.match(await cerrar.getAttribute("title"), /próximamente/, "con su motivo")
console.log("  cerrar: deshabilitado con su motivo")

// ── 2 · Iniciar desde el detalle ───────────────────────────────────
const verOT = async (id) => {
  await p.locator("tr", { hasText: id }).getByRole("button", { name: "Ver OT" }).click()
  await esperar()
}
await verOT("OT-12")
assert.ok(await p.locator('[data-prueba="agregar-costos-ot"]').isDisabled(), "«Agregar costos» deshabilitado")
await captura("2-detalle")
await boton("Iniciar OT").click()
await esperar(1500)
assert.deepEqual(ultima(), { metodo: "PATCH", ruta: "/api/maintenance-work-orders/41", cuerpo: { status: "en-proceso", version: 3 } })
console.log("  iniciar: un PATCH con su version")

// ── 3 · Poner en espera, con motivo ────────────────────────────────
if (!(await boton("Poner en espera").isVisible().catch(() => false))) await verOT("OT-12")
await boton("Poner en espera").click()
await esperar()
const antesEspera = cuantas()
await modal().locator("textarea").fill("Falta el filtro de aceite")
await modal().locator("footer button").last().click()
await esperar(1500)
assert.ok(cuantas() > antesEspera, "la espera se guarda")
assert.deepEqual(ultima().cuerpo, { status: "en-espera", waitingReason: "Falta el filtro de aceite", version: 4 })
console.log("  en espera: con su motivo")

// ── 4 · Reanudar desde la lista, deshacer desde el detalle ─────────
await p.keyboard.press("Escape").catch(() => {})
await esperar(400)
if (await boton("Cerrar").isVisible().catch(() => false)) await boton("Cerrar").click()
await esperar(400)
await p.locator('[data-prueba="accion-ot-OT-12"]').click()
await esperar(1500)
assert.deepEqual(ultima().cuerpo, { status: "en-proceso", version: 5 }, "reanudar")
await verOT("OT-12")
await boton("Deshacer inicio").click()
await esperar(1500)
assert.deepEqual(ultima().cuerpo, { status: "programada", version: 6 }, "deshacer el inicio")
console.log("  reanudar y deshacer el inicio")

// ── 5 · Editar la planificacion; y si otra persona la cambio ───────
if (!(await boton("Editar planificacion").isVisible().catch(() => false))) await verOT("OT-12")
await boton("Editar planificacion").click()
await esperar()
await modal().getByLabel("Responsable").fill("Luis Vera")
await modal().locator("footer button").last().click()
await esperar(1500)
assert.deepEqual(ultima().cuerpo, { assignedTo: "Luis Vera", version: 7 }, "solo el responsable, con su version")
console.log("  planificacion: solo lo que cambio")

if (!(await boton("Editar planificacion").isVisible().catch(() => false))) await verOT("OT-12")
conflictoEnElProximoPatch = true
await boton("Editar planificacion").click()
await esperar()
await modal().getByLabel("Taller / proveedor").fill("Taller Sur")
await modal().locator("footer button").last().click()
await esperar(1500)
const textoConflicto = await p.locator("body").innerText()
assert.match(textoConflicto, /Otra persona cambió esta orden/, "el 409 se dice")
assert.equal(ot("41").workshop, "Taller Norte", "y no se guardo")
await captura("3-conflicto")
console.log("  conflicto: la pantalla lo dice")
const cancelarModal = modal().getByRole("button", { name: /^Cancelar$/ })
if (await cancelarModal.isVisible().catch(() => false)) await cancelarModal.click()
await esperar(500)

// ── 6 · Recargar: lo guardado vuelve de la API ─────────────────────
// (su historial no se dibuja en el detalle: lo lleva la exportacion de la
// OT, y su forma la prueba `operacionesDeMantenciones.test.js`)
await ir("/app/company-001/mantenciones-previa")
await p.locator(".maintenance-module-nav button", { hasText: /rdenes/ }).click()
await esperar()
await verOT("OT-12")
const detalle = await modal().innerText()
assert.match(detalle, /Luis Vera/, "el responsable guardado")
assert.doesNotMatch(detalle, /Tecnico asignado|Taller asignado|15\/08\/2026/, "y nada inventado")
await captura("4-recargada")
console.log("  recargar: lo guardado, nada inventado")

// ── 7 · Anular, con motivo ─────────────────────────────────────────
// OT-12 volvio a programada sin uso: su pantalla ofrece ELIMINARLA, igual
// que la API. La que se anula es la que esta en proceso.
assert.ok(await boton("Eliminar OT").isVisible(), "sin uso, se ofrece eliminar")
await boton("Cerrar").click()
await esperar(400)
await verOT("OT-13")
await boton("Anular OT").click()
await esperar()
await modal().locator("textarea").fill("Se hizo en otra OT")
await modal().locator("footer button").last().click()
await esperar(1500)
assert.deepEqual(ultima().cuerpo, { status: "cancelada", cancellationReason: "Se hizo en otra OT", version: 3 })
console.log("  anular: con su motivo")

// ── 8 · Crear desde la flota: lo escrito, y nada inventado ─────────
await p.locator(".maintenance-module-nav button").first().click()
await esperar()
await captura("5-flota")
await p.locator("tr", { hasText: "BHVR49" }).getByRole("button", { name: /Ver planes/ }).click()
await esperar(600)
await p.getByRole("button", { name: "Crear OT" }).first().click()
await esperar()
const responsable = modal().getByLabel("Responsable *")
assert.equal(await responsable.inputValue(), "", "sin responsable inventado")
assert.equal(await modal().getByLabel("Taller / proveedor *").inputValue(), "", "sin taller inventado")
await responsable.fill("Pedro Soto")
await modal().getByLabel("Taller / proveedor *").fill("Lubricentro Temuco")
await modal().getByLabel("Fecha planificada *").fill("2026-11-26")
await modal().locator("summary", { hasText: "Presupuesto" }).click()
await modal().getByLabel("Mano de obra ($)").fill("45000")
await captura("5-crear")
await modal().getByRole("button", { name: "Crear OT" }).click()
await esperar(1500)
const alta = ultima()
assert.equal(alta.metodo, "POST")
assert.equal(alta.ruta, "/api/maintenance-work-orders")
assert.equal(alta.cuerpo.assetId, "1", "el vehiculo desnudo")
assert.equal(alta.cuerpo.planId, "71", "y el plan")
assert.deepEqual([alta.cuerpo.assignedTo, alta.cuerpo.workshop, alta.cuerpo.scheduledFor, alta.cuerpo.estimatedLabor, alta.cuerpo.estimatedParts],
  ["Pedro Soto", "Lubricentro Temuco", "2026-11-26", 45000, null], "lo escrito, y lo no escrito en nada")
assert.match(alta.cuerpo.clientKey, /^OT-\d+-\d{4}-/, "con su clave de reintento")
console.log(`  crear: ${JSON.stringify(alta.cuerpo)}`)

// ── 9 · Eliminar la que no tiene uso ───────────────────────────────
const nueva = estado.ordenes[0]
await p.locator(".maintenance-module-nav button", { hasText: /rdenes/ }).click()
await esperar()
await verOT(`OT-${nueva.number}`)
await boton("Eliminar OT").click()
await esperar()
await modal().locator("textarea").fill("Creada por error")
await modal().locator("footer button").last().click()
await esperar(1500)
assert.deepEqual([ultima().metodo, ultima().ruta], ["DELETE", `/api/maintenance-work-orders/${nueva.id}?version=1`])
console.log("  eliminar: DELETE con su version")

assert.deepEqual(avisosDeIds, [], `ningun id necesita la puerta: ${avisosDeIds.join(" | ")}`)
assert.deepEqual(errores, [], `sin errores: ${errores.join(" | ")}`)
await nav.close()
console.log(`OK mantenciones_ordenes (${escrituras.length} escrituras)`)
