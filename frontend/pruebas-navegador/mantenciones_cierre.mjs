/*
 * MANTENCIONES, ETAPA 5 (23-11-2026): CERRAR una OT, sus COSTOS, sus
 * EVIDENCIAS en S3 y RENOVAR el plan, desde su interfaz.
 *
 * (La cabecera de la API simulada es la de mantenciones_ordenes.mjs, con
 * las rutas del cierre agregadas.)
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
const SALIDA = "/salida/mantenciones-cierre"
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
  ordenes: [orden("41", 12, "asset-2", "72", "programada"), orden("42", 13, "asset-2", "73", "en-proceso"),
    // Con costos YA registrados («Agregar costos»): el cierre no los repite.
    orden("43", 14, "asset-1", "71", "en-proceso", { assetName: "BHVR49 - 25 - TF", total: 21000, itemCount: 2,
      estimatedLabor: 5000 })],
}
const escrituras = []
const evidencias = []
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
  const cuerpoSiEsJson = () => { try { return cuerpo() } catch { return "(archivo)" } }
  if (metodo !== "GET" && !/auth\//.test(ruta)) escrituras.push({ metodo, ruta: ruta + url.search, cuerpo: q.postData() ? cuerpoSiEsJson() : null })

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
  // ── LO DE LA ETAPA 5 ──
  if (ruta === "/api/maintenance-evidence" && metodo === "POST") {
    const n = evidencias.length + 1
    const e = { storageId: `ev-${n}`, name: url.searchParams.get("nombre"), size: (q.postDataBuffer() || []).length, type: "application/pdf" }
    evidencias.push({ ...e, empresa: url.searchParams.get("companyId") })
    return json(e, 201)
  }
  const ev = ruta.match(/^\/api\/maintenance-evidence\/([^/]+)(\/enlace)?$/)
  if (ev && metodo === "DELETE") return r.fulfill({ status: 204, body: "" })
  if (ev) return json({ url: `${BASE}/firmado/${ev[1]}`, name: "x" })
  // LA LECTURA DE CIERRE LA PONE EL SISTEMA (14-12-2026): la API dice cual es.
  if (/^\/api\/maintenance-work-orders\/[^/]+\/lectura-de-cierre$/.test(ruta)) {
    return json({ valor: 155000, fuente: "can", medida: "odometro", unidad: "km", rotulo: "Odómetro CAN" })
  }
  const cierre = ruta.match(/^\/api\/maintenance-work-orders\/([^/]+)\/cierre$/)
  if (cierre) {
    const o = estado.ordenes.find((x) => x.id === cierre[1])
    const c = cuerpo()
    Object.assign(o, { status: "finalizada", closedBy: c.closedBy, workPerformed: c.workPerformed, closingReading: 155000,
      closedAt: new Date().toISOString(), version: o.version + 1, evidence: evidencias.filter((e) => c.evidence.includes(e.storageId)) })
    const p = estado.planes.find((x) => x.id === o.planId)
    if (p && !c.nextDue) Object.assign(p, { renewalPendingSince: o.closedAt, version: p.version + 1,
      lastExecution: { orderId: o.id, number: o.number, closedAt: o.closedAt, reading: 155000 } })
    return json(o)
  }
  const renov = ruta.match(/^\/api\/maintenance-plans\/([^/]+)\/renovacion$/)
  if (renov) {
    const p = estado.planes.find((x) => x.id === renov[1])
    Object.assign(p, { cycle: p.cycle + 1, baseValue: p.lastExecution.reading, baseDate: p.lastExecution.closedAt,
      renewalPendingSince: null, version: p.version + 1 })
    return json(p)
  }
  if (/\/items$/.test(ruta) && metodo === "POST") return json({ id: "1" }, 201)
  if (ruta === "/api/maintenance-work-orders/43/items") return json([
    { id: "1", type: "mano-obra", description: "Mano de obra", quantity: 1, unitPrice: 20000, total: 20000, document: "F-9", date: "2026-11-23" },
    { id: "2", type: "otro", description: "Otros costos", quantity: 1, unitPrice: 1000, total: 1000, document: "F-9", date: "2026-11-23" }])
  if (/\/items$/.test(ruta)) return json([])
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


await ir("/app/company-001/mantenciones")
await p.locator(".maintenance-navigation-bar").waitFor({ timeout: 20000 })
const aOrdenes = async () => {
  await p.locator(".maintenance-module-nav button", { hasText: /rdenes/ }).click()
  await esperar()
}
await aOrdenes()

// ── 1 · Un costo en una OT abierta son sus items ───────────────────
const verOT = async (id) => {
  await p.locator("tr", { hasText: id }).getByRole("button", { name: "Ver OT" }).click()
  await esperar()
}
await verOT("OT-13")
assert.ok(!(await p.locator('[data-prueba="agregar-costos-ot"]').isDisabled()), "«Agregar costos» habilitado")
await p.locator('[data-prueba="agregar-costos-ot"]').click()
await esperar()
await captura("1-costo")
await modal().getByLabel(/Mano de obra/).first().fill("20000")
await modal().locator("footer button").last().click()
await esperar(1500)
const costo = escrituras.filter((e) => /\/items$/.test(e.ruta))
assert.deepEqual(costo.map((e) => [e.ruta, e.cuerpo.tipo, e.cuerpo.precioUnitario]), [["/api/maintenance-work-orders/42/items", "mano-obra", 20000]],
  `un item de mano de obra (${JSON.stringify(costo)})`)
console.log("  costo: un item, sin montos en cero")

// ── 2 · Adjuntar y descartar: el archivo se borra de S3 ────────────
await ir("/app/company-001/mantenciones")
await aOrdenes()
const cerrarBtn = p.locator('[data-prueba="accion-ot-OT-13"]')
assert.ok(!(await cerrarBtn.isDisabled()), "«Cerrar OT» habilitado")
await cerrarBtn.click()
await esperar()
const archivo = { name: "factura.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 prueba") }
await modal().locator('input[type="file"]').setInputFiles(archivo)
await esperar(1200)
const subida = escrituras.find((e) => e.ruta.startsWith("/api/maintenance-evidence?"))
assert.ok(subida && /companyId=company-001/.test(subida.ruta) && /nombre=factura\.pdf/.test(subida.ruta), `se sube al elegirla (${subida?.ruta})`)
await modal().getByRole("button", { name: /^Cancelar$/ }).click()
// Con un archivo elegido hay cambios: Cancelar pregunta (tanda 5).
await p.locator('[data-prueba="descartar-cambios"]').click()
await esperar(1500)
assert.ok(escrituras.some((e) => e.metodo === "DELETE" && e.ruta === "/api/maintenance-evidence/ev-1"), "descartada: se borra")
console.log("  evidencia descartada: DELETE")

// ── 3 · Cerrar: UN cierre con todo ─────────────────────────────────
await cerrarBtn.click()
await esperar()
await modal().locator("textarea").first().fill("Cambio de pastillas de freno")
await modal().getByLabel(/Responsable del cierre/).fill("Pedro Soto")
// La lectura no se escribe: se ve con su fuente, y no es un campo editable.
const lectura = modal().locator('[data-prueba="cierre-lectura"]')
await lectura.waitFor({ timeout: 10000 })
await esperar(400)
const textoLectura = (await lectura.textContent()).trim()
console.log(`  lectura de cierre: «${textoLectura}»`)
assert.equal(textoLectura, "Odómetro CAN: 155.000 km", "la lectura del sistema con su fuente")
assert.equal(await modal().locator('[data-campo-cierre="closingReading"] input').count(), 0, "y no hay donde escribirla")
await modal().getByLabel(/^Mano de obra/).fill("45000")
await modal().getByLabel(/^Factura/).fill("F-123")
await modal().locator('input[type="file"]').setInputFiles(archivo)
await esperar(1200)
const definirDespues = modal().getByLabel("Definir despues")
if (await definirDespues.count()) await definirDespues.check()
await captura("2-cierre")
await modal().locator("footer button").last().click()
await esperar(2000)
const cerro = escrituras.find((e) => /\/cierre$/.test(e.ruta))
assert.ok(cerro, "se mando el cierre")
assert.equal(cerro.ruta, "/api/maintenance-work-orders/42/cierre")
assert.deepEqual([cerro.cuerpo.version, cerro.cuerpo.workPerformed, cerro.cuerpo.closedBy, cerro.cuerpo.closingReading,
  cerro.cuerpo.invoice, cerro.cuerpo.evidence, cerro.cuerpo.nextDue],
  [3, "Cambio de pastillas de freno", "Pedro Soto", "155000", "F-123", ["ev-2"], null], `el cierre (${JSON.stringify(cerro.cuerpo)})`)
assert.equal(cerro.cuerpo.observations, "", "sin la observacion de ejemplo del prototipo")
assert.match(cerro.cuerpo.laborCost, /45/)
console.log(`  cierre: ${JSON.stringify(cerro.cuerpo)}`)

// ── 3b · Una OT con costos ya registrados: el cierre no los repite ──
// La OT-2 de produccion (23-11-2026) quedo con $42.000 por $21.000: el
// formulario proponia los costos registrados y el cierre los volvia a grabar.
await ir("/app/company-001/mantenciones")
await aOrdenes()
await p.locator('[data-prueba="accion-ot-OT-14"]').click()
await esperar()
const nota = modal().locator('[data-prueba="cierre-costos-registrados"]')
assert.ok(await nota.isVisible(), "dice que ya hay costos registrados")
assert.match(await nota.innerText(), /21\.000/, `con su total (${await nota.innerText()})`)
const montos = await Promise.all(["Mano de obra", "Costo de repuestos", "Otros costos"].map((n) => modal().getByLabel(new RegExp(`^${n}`)).inputValue()))
assert.ok(montos.every((v) => !/[1-9]/.test(v)), `los campos arrancan en cero, no en lo registrado ni en lo estimado (${montos})`)
await captura("3b-cierre-con-costos")
await modal().getByRole("button", { name: /^Cancelar$/ }).click()
await esperar()
console.log(`  cierre con costos registrados: nota «${(await nota.count()) ? "" : "ok"}», campos ${montos.join(" / ")}`)

// ── 4 · Renovar el plan ────────────────────────────────────────────
await ir("/app/company-001/mantenciones")
await p.locator("tr", { hasText: "KXSG70" }).getByRole("button", { name: /Ver planes/ }).click()
await esperar(600)
await captura("3-pendiente")
await p.getByRole("button", { name: "Renovar plan" }).first().click()
await esperar()
await captura("4-renovar")
await modal().locator("footer button").last().click()
await esperar(1500)
const renovo = escrituras.find((e) => /\/renovacion$/.test(e.ruta))
assert.deepEqual([renovo?.ruta, renovo?.cuerpo], ["/api/maintenance-plans/73/renovacion", { cycle: 1 }], `renovar (${JSON.stringify(renovo)})`)
console.log("  renovar: una renovacion con el ciclo que se vio")

// ── 5 · La evidencia de una OT cerrada se descarga por su enlace ──
await aOrdenes()
const historial = p.getByRole("button", { name: /Historial|Finalizadas|Cerradas/ }).first()
if (await historial.count()) { await historial.click(); await esperar() }
await verOT("OT-13")
await captura("5-cerrada")
const pedidosEnlace = []
p.on("request", (q) => { if (/\/enlace$/.test(q.url())) pedidosEnlace.push(q.url()) })
await modal().locator(".order-detail-evidence li", { hasText: "factura.pdf" }).getByRole("link", { name: "Descargar" }).click()
await esperar(1200)
assert.equal(pedidosEnlace.length, 1, "pide el enlace firmado")
console.log("  descarga: por el enlace firmado")

assert.deepEqual(avisosDeIds, [], `ningun id necesita la puerta: ${avisosDeIds.join(" | ")}`)
assert.deepEqual(errores, [], `sin errores: ${errores.join(" | ")}`)
await nav.close()
console.log(`OK mantenciones_cierre (${escrituras.length} escrituras)`)
