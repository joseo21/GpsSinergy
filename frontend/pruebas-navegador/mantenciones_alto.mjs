/*
 * MANTENCIONES CON POCO ALTO (14-12-2026): a 1.024 x 576 (y a zoom 150 %) la
 * tabla de Ordenes quedaba en una caja de ~79 px y el pie tapaba las filas.
 *
 *   Ordenes e Historial   al menos 4 filas a la vista dentro de la caja, sin
 *                         que el pie las tape, y «Cerrar OT» se puede apretar
 *   Flota                 su primera fila se puede apretar
 *   Analisis              se puede llegar hasta el final desplazando
 *
 * A 1.440, 1.024, 1.024 x 576, zoom 125/150 % y telefono.
 *
 *     SPEC=mantenciones_alto.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["1024x576", 1024, 576, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]].filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const fallas = []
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
    orden("44", 15, "asset-2", "72", "finalizada", { closedAt: "2026-11-20T15:00:00+00:00", total: 21000, itemCount: 1 }),
    ...[16, 17, 18, 19, 20].map((n) => orden(String(30 + n), n, n % 2 ? "asset-1" : "asset-2", null, n % 2 ? "programada" : "en-proceso", { odometerOpen: 70000 })),
    ...[21, 22, 23, 24, 25].map((n) => orden(String(30 + n), n, "asset-1", null, "finalizada", { closedAt: `2026-11-${n - 5}T15:00:00+00:00`, total: 10000, itemCount: 1 }))],
}
const escrituras = []
const evidencias = []
let conflictoEnElProximoPatch = false

const nav = await firefox.launch()
for (const [ancho, w, h, dpr] of ANCHOS) {
escrituras.length = 0
const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, timezoneId: "America/Santiago", hasTouch: ancho === "telefono" })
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
    const o = estado.ordenes.find((x) => x.id === cierreOt[1])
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
  const planDel = ruta.match(/^\/api\/maintenance-plans\/([^/]+)$/)
  if (planDel && metodo === "DELETE") return r.fulfill({ status: 204, body: "" })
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

const falla = (t) => fallas.push(`${ancho}: ${t}`)
const ir = async (url) => { const go = () => p.goto(`${BASE}${url}`, { waitUntil: "networkidle" }); await go().catch(go); await p.waitForTimeout(1500) }
const esperar = (ms = 800) => p.waitForTimeout(ms)
// Filas de la tabla de Ordenes que se ven Y se pueden apretar (lo de arriba
// del punto central de la fila es la fila misma, no el pie ni otra cosa).
const filasUsables = () => p.evaluate(() => {
  const caja = document.querySelector(".orders-table-wrap")
  if (!caja) return { usables: 0, alto: 0 }
  caja.scrollIntoView({ block: "start" })
  caja.scrollLeft = 0
  const borde = caja.getBoundingClientRect().left
  const filas = [...caja.querySelectorAll("tbody tr")]
  const usables = filas.filter((tr) => {
    const r = tr.getBoundingClientRect()
    if (r.height <= 0 || r.bottom > innerHeight || r.top < 0) return false
    const e = document.elementFromPoint(Math.max(r.left, borde) + 40, r.top + r.height / 2)
    return e && tr.contains(e)
  }).length
  const tr0 = filas[0]; const r0 = tr0?.getBoundingClientRect()
  const e0 = r0 ? document.elementFromPoint(Math.max(r0.left, borde) + 40, r0.top + r0.height / 2) : null
  return { usables, total: filas.length, alto: Math.round(caja.getBoundingClientRect().height),
    primera: r0 ? `fila en ${Math.round(r0.top)}-${Math.round(r0.bottom)} de ${innerHeight}, encima: ${e0?.tagName}.${String(e0?.className || "").slice(0, 40)}` : "" }
})
try {
  await ir("/app/company-001/mantenciones")
  await p.locator(".maintenance-navigation-bar").waitFor({ timeout: 20000 })
  // ── Flota ──
  const flota = await p.evaluate(() => {
    const b = [...document.querySelectorAll("main button")].find((x) => /Ver planes/.test(x.textContent))
    if (!b) return "sin boton"
    b.scrollIntoView({ block: "center" })
    const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return e && (e === b || b.contains(e)) ? "se puede apretar" : `tapado por ${e?.className}`
  })
  if (flota !== "se puede apretar") falla(`Flota: «Ver planes» ${flota}`)
  // ── Ordenes abiertas ──
  await p.locator(".maintenance-module-nav button", { hasText: /rdenes/ }).click()
  await esperar()
  const abiertas = await filasUsables()
  const accion = p.locator('[data-prueba^="accion-ot-"]').first()
  let cerrar = "no"
  try {
    await accion.click({ timeout: 5000 }); cerrar = "si"; await esperar(500)
    await p.locator(".maintenance-modal, [role='dialog']").last().getByRole("button", { name: /^Cancelar$/ }).last().click().catch(() => p.keyboard.press("Escape"))
    await esperar(500)
  } catch { cerrar = "NO se puede apretar" }
  // ── Historial ──
  await p.getByRole("button", { name: /^Historial/ }).first().click().catch(() => {})
  await esperar()
  const historial = await filasUsables()
  // ── Analisis ──
  await p.locator(".maintenance-module-nav button", { hasText: /nalisis/ }).click()
  await esperar(1200)
  const analisis = await p.evaluate(() => {
    const todo = [...document.querySelectorAll("main *")].filter((x) => x.offsetParent && x.children.length === 0 && x.getBoundingClientRect().height > 0)
    const ultimo = todo.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0]
    if (!ultimo) return "vacio"
    ultimo.scrollIntoView({ block: "end" })
    const r = ultimo.getBoundingClientRect()
    return r.bottom <= innerHeight + 1 && r.top >= 0 ? "se llega al final" : `el final queda fuera (${Math.round(r.bottom)} > ${innerHeight})`
  })
  console.log(`  ${ancho.padEnd(9)} Flota ${flota} · Ordenes ${abiertas.usables}/${abiertas.total} filas usables (caja ${abiertas.alto} px), «Cerrar OT» ${cerrar} · Historial ${historial.usables}/${historial.total} (caja ${historial.alto} px${historial.usables ? "" : `; ${historial.primera}`}) · Analisis ${analisis}`)
  if (abiertas.usables < Math.min(4, abiertas.total)) falla(`Ordenes: ${abiertas.usables} filas usables de ${abiertas.total} (caja ${abiertas.alto} px)`)
  if (historial.usables < Math.min(4, historial.total)) falla(`Historial: ${historial.usables} filas usables de ${historial.total} (caja ${historial.alto} px)`)
  if (cerrar !== "si") falla(`«Cerrar OT» ${cerrar}`)
  if (analisis !== "se llega al final") falla(`Analisis: ${analisis}`)
} catch (e) {
  await p.screenshot({ path: `/salida/alto-${ancho}.png` }).catch(() => {})
  falla(String(e.message).split("\n").slice(0, 6).join(" | "))
}
if (erroresDePagina.length) falla(erroresDePagina.join(" | "))
await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK mantenciones_alto")
