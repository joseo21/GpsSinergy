/*
 * «CERRAR OT» NUNCA QUEDA SIN RESPUESTA (23-11-2026).
 *
 * Lo que reporto el usuario con la OT-2: el boton no hacia nada y la lectura
 * decia 3520458 con el vehiculo en 78.644 km. Y desde el 14-12-2026 LA LECTURA
 * LA PONE EL SISTEMA: no se escribe. Se exige:
 *
 *   - la lectura se MUESTRA en solo lectura con su fuente («Odómetro del
 *     equipo: 78.644,1 km») y el proximo vencimiento se propone con ella mas
 *     el intervalo del plan
 *   - apretar con errores NO manda nada: cada campo dice lo suyo en rojo y
 *     el formulario sube hasta el primero, que queda a la vista
 *   - el resumen explica el proximo vencimiento, y con «Definir despues» dice
 *     que hacer
 *   - SIN LECTURA: se cierra igual, dice «Sin lectura disponible», y el proximo
 *     vencimiento por km no se puede definir ahora
 *
 *     SPEC=mantenciones_cierre_validacion.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/mantenciones-cierre-validacion"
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
  ordenes: [orden("41", 12, "asset-2", "72", "programada"), orden("42", 13, "asset-2", "73", "en-proceso", { odometerOpen: 78000 }),
    orden("43", 14, "asset-1", "71", "en-proceso", { odometerOpen: 150000 })],
}
const escrituras = []
const evidencias = []
let conflictoEnElProximoPatch = false

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const erroresDePagina = []
p.on("pageerror", (e) => erroresDePagina.push(String(e)))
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
      vehiculo: a.id === "1" ? "BHVR49 - 25 - TF" : "KXSG70 - 31 - TF", patente: null, assetType: "truck",
      odometro: a.id === "2" ? "78.644,1 km" : a.odometro })))
  }
  if (/^\/api\/maintenance-work-orders\/[^/]+\/lectura-de-cierre$/.test(ruta)) {
    return json(ruta.includes("/43/")
      ? { valor: null, fuente: "sin-lectura", medida: "odometro", unidad: "km", rotulo: "Sin lectura disponible" }
      : { valor: 78644.1, fuente: "equipo", medida: "odometro", unidad: "km", rotulo: "Odómetro del equipo" })
  }
  const cierreOt = ruta.match(/^\/api\/maintenance-work-orders\/([^/]+)\/cierre$/)
  if (cierreOt) {
    const o = ot(cierreOt[1])
    Object.assign(o, { status: "finalizada", closedAt: new Date().toISOString(), version: o.version + 1, closingReading: cierreOt[1] === "43" ? null : 78644.1 })
    return json(o)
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
  const cierre = ruta.match(/^\/api\/maintenance-work-orders\/([^/]+)\/cierre$/)
  if (cierre) {
    const o = estado.ordenes.find((x) => x.id === cierre[1])
    const c = cuerpo()
    Object.assign(o, { status: "finalizada", closedBy: c.closedBy, workPerformed: c.workPerformed, closingReading: Number(c.closingReading),
      closedAt: new Date().toISOString(), version: o.version + 1, evidence: evidencias.filter((e) => c.evidence.includes(e.storageId)) })
    const p = estado.planes.find((x) => x.id === o.planId)
    if (p && !c.nextDue) Object.assign(p, { renewalPendingSince: o.closedAt, version: p.version + 1,
      lastExecution: { orderId: o.id, number: o.number, closedAt: o.closedAt, reading: Number(c.closingReading) } })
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
await p.locator(".maintenance-module-nav button", { hasText: /rdenes/ }).click()
await esperar()
await p.locator('[data-prueba="accion-ot-OT-13"]').click()
await esperar()
const lectura = modal().locator('[data-prueba="cierre-lectura"]')
const proximo = modal().locator('[data-prueba="cierre-proximo"]')
const resumen = modal().locator('[data-prueba="cierre-proximo-resumen"]')

// ── 1 · La lectura la pone el sistema: se ve con su fuente, no se escribe ──
await lectura.waitFor()
await p.waitForFunction(() => !/Obteniendo/.test(document.querySelector('[data-prueba="cierre-lectura"]')?.textContent || ""), null, { timeout: 10000 })
assert.equal((await lectura.textContent()).trim(), "Odómetro del equipo: 78.644,1 km", "la lectura del sistema, con su fuente")
assert.equal(await modal().locator('[data-campo-cierre="closingReading"] input').count(), 0, "no hay donde escribirla")
assert.equal(await proximo.inputValue(), "88.644,1", "el proximo: la lectura mas el intervalo del plan (10.000 km)")
assert.equal(await resumen.innerText(), "88.644,1 km", "y el resumen lo dice")
await captura("1-propuesto")
console.log("  muestra: «Odómetro del equipo: 78.644,1 km» y propone 88.644,1 km")

// ── 2 · Con errores no se manda nada ───────────────────────────────
await proximo.fill("78.000")
await modal().locator("textarea").first().fill("")
const antes = escrituras.length
await modal().locator("footer button").last().click()
await esperar(1200)
assert.equal(escrituras.length, antes, "con errores no se manda nada")
const errores = await modal().locator(".close-field-message").allInnerTexts()
console.log(`  errores: ${JSON.stringify(errores)}`)
assert.ok(errores.includes("Describe el trabajo realizado."), "el trabajo, en rojo")
assert.ok(errores.includes("Tiene que ser mayor que la lectura de cierre (78.644,1 km)."), "y el proximo vencimiento, con la lectura del sistema")
const primero = await modal().locator('[data-campo-cierre="workPerformed"]').boundingBox()
const alto = (await p.viewportSize()).height
assert.ok(primero && primero.y >= 0 && primero.y + 20 <= alto, `el primero queda a la vista (${primero?.y} de ${alto})`)
assert.ok(await modal().locator('[data-campo-cierre="workPerformed"] textarea').evaluate((t) => t === document.activeElement), "y con el foco")
await captura("2-errores")

// ── 3 · «Definir despues» explica que hacer ────────────────────────
await modal().getByLabel("Definir despues").check()
await esperar(300)
assert.match(await resumen.innerText(), /Queda pendiente: despues de cerrar, confirmalo con «Renovar plan» en la flota/, "dice que hacer")
await modal().getByLabel("Definir ahora").check()
await esperar(300)

// ── 4 · Corregido, cierra ──────────────────────────────────────────
await proximo.fill("88.700")
await modal().locator("textarea").first().fill("Cambio de pastillas")
await esperar(300)
assert.deepEqual(await modal().locator(".close-field-message").allInnerTexts(), [], "sin errores")
await modal().locator("footer button").last().click()
await esperar(2000)
const cerro = escrituras.find((e) => /\/42\/cierre$/.test(e.ruta))
assert.ok(cerro, "se mando el cierre")
assert.deepEqual([cerro.cuerpo.nextDue, cerro.cuerpo.workPerformed], ["88700", "Cambio de pastillas"], `el cierre (${JSON.stringify(cerro.cuerpo)})`)
console.log(`  cierre: ${JSON.stringify({ proximo: cerro.cuerpo.nextDue })} (la lectura la toma la API)`)

// ── 5 · Sin lectura: se cierra igual, sin inventar ─────────────────
await ir("/app/company-001/mantenciones")
await p.locator(".maintenance-module-nav button", { hasText: /rdenes/ }).click()
await esperar()
await p.locator('[data-prueba="accion-ot-OT-14"]').click()
await esperar()
await p.waitForFunction(() => !/Obteniendo/.test(document.querySelector('[data-prueba="cierre-lectura"]')?.textContent || ""), null, { timeout: 10000 })
assert.equal((await lectura.textContent()).trim(), "Sin lectura disponible", "sin lectura, lo dice")
assert.match(await modal().locator('[data-campo-cierre="closingReading"] .close-field-hint').innerText(), /se cierra sin lectura y queda anotado/)
await modal().locator("textarea").first().fill("Revision")
const definirAhora = await modal().getByRole("radio", { name: "Definir ahora" }).isChecked().catch(() => false)
if (definirAhora) {
  await modal().locator("footer button").last().click()
  await esperar(800)
  assert.ok((await modal().locator(".close-field-message").allInnerTexts()).some((t) => /no tiene lectura disponible/.test(t)), "sin lectura no se define ahora el proximo por km")
  await modal().getByRole("radio", { name: "Definir despues" }).check()
}
await modal().locator("footer button").last().click()
await esperar(1800)
const cerroSin = escrituras.find((e) => /\/43\/cierre$/.test(e.ruta))
assert.ok(cerroSin && cerroSin.cuerpo.nextDue == null, `se cierra sin lectura y sin proximo (${JSON.stringify(cerroSin?.cuerpo)})`)
await captura("3-sin-lectura")
console.log("  sin lectura: se cierra, sin inventar el valor")

assert.deepEqual(avisosDeIds, [], `ningun id necesita la puerta: ${avisosDeIds.join(" | ")}`)
assert.deepEqual(erroresDePagina, [], "sin errores de pagina")
await nav.close()
console.log(`OK mantenciones_cierre_validacion (${escrituras.length} escrituras)`)
