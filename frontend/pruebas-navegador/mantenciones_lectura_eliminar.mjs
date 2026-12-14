/*
 * LA LECTURA DE CIERRE Y «ELIMINAR MANTENCION Y OT» (14-12-2026), en los 5 anchos.
 *
 *   cierre    la lectura se ve en solo lectura con su fuente, dentro de la
 *             pantalla, y no hay donde escribirla
 *   eliminar  una mantencion con una OT en curso NO se elimina («anulalas
 *             primero»), sin mandar nada; una con una OT programada y una
 *             finalizada se elimina: la programada se va y la finalizada dice
 *             «Se conserva en el historial»
 *
 *     SPEC=mantenciones_lectura_eliminar.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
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
    orden("44", 15, "asset-2", "72", "finalizada", { closedAt: "2026-11-20T15:00:00+00:00", total: 21000, itemCount: 1 })],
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
const ot = (id) => estado.ordenes.find((o) => o.id === id)
const modal = () => p.locator(".maintenance-modal, [role='dialog']").last()
const esperar = (ms = 900) => p.waitForTimeout(ms)
try {
  // ── cierre ──
  await ir("/app/company-001/mantenciones")
  await p.locator(".maintenance-navigation-bar").waitFor({ timeout: 20000 })
  await p.locator(".maintenance-module-nav button", { hasText: /rdenes/ }).click()
  await esperar()
  // Se busca por numero: a zoom 150 % la tabla de Ordenes tiene ~79 px de alto
  // y entra UNA fila (pendiente aparte, 14-12-2026; ya estaba en produccion).
  await p.getByPlaceholder(/Buscar OT/).first().fill("OT-13")
  await esperar(500)
  const accion = p.locator('[data-prueba="accion-ot-OT-13"]')
  if (process.env.SOLO === "sonda") console.log("    sonda:", JSON.stringify(await p.evaluate(() => ({
    filas: document.querySelectorAll("main tbody tr").length,
    acciones: [...document.querySelectorAll('[data-prueba^="accion-ot-"]')].map((b) => b.getAttribute("data-prueba")),
    verOT: document.querySelectorAll("main tbody button").length,
    tabla: Math.round(document.querySelector("main table")?.getBoundingClientRect().height || 0),
  }))))
  const tapado = await accion.evaluate((b) => { b.scrollIntoView({ block: "center" }); const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !(e === b || b.contains(e)) }).catch(() => true)
  if (tapado) {
    await p.getByRole("button", { name: /Ampliar tabla/ }).first().click()
    await esperar(700)
    console.log(`  ${ancho.padEnd(8)} (la OT no se ve en la tabla: se usa «Ampliar tabla»; ${await accion.count()} botones)`)
  }
  await accion.last().click()
  await esperar()
  const lectura = modal().locator('[data-prueba="cierre-lectura"]')
  await p.waitForFunction(() => !/Obteniendo/.test(document.querySelector('[data-prueba="cierre-lectura"]')?.textContent || ""), null, { timeout: 10000 })
  await lectura.scrollIntoViewIfNeeded()
  const texto = (await lectura.textContent()).trim()
  const caja = await lectura.boundingBox()
  const inputs = await modal().locator('[data-campo-cierre="closingReading"] input').count()
  console.log(`  ${ancho.padEnd(8)} cierre: «${texto}» · ancho ${Math.round(caja?.width || 0)} px · campos para escribir ${inputs}`)
  if (texto !== "Odómetro del equipo: 78.644,1 km") falla(`cierre: «${texto}»`)
  if (inputs) falla("cierre: hay donde escribir la lectura")
  if (!caja || caja.x < 0 || caja.x + caja.width > w + 1) falla(`cierre: la lectura se sale de la pantalla (${JSON.stringify(caja)})`)
  await p.keyboard.press("Escape")
  await esperar(500)

  // ── eliminar ──
  await ir("/app/company-001/mantenciones")
  await p.locator(".maintenance-navigation-bar").waitFor({ timeout: 20000 })
  await p.locator("tr", { hasText: "KXSG70 - 31 - TF" }).getByRole("button", { name: /Ver planes/ }).first().click()
  await esperar(700)
  const borrarPlan = async (nombre) => {
    const fila = p.locator(".fleet-plan-row, article, tr, li").filter({ hasText: nombre }).filter({ has: p.locator("button.fleet-plan-delete") }).last()
    await fila.locator("button.fleet-plan-delete").first().click()
    await esperar(700)
  }
  await borrarPlan("Revision de frenos")
  const bloquea = await modal().locator('[data-prueba="eliminar-plan-ot-bloquea"]').count()
  const aviso = (await modal().locator('[data-prueba="eliminar-plan-aviso"]').innerText().catch(() => "")).trim()
  const n0 = escrituras.length
  await p.getByRole("button", { name: /^Eliminar mantencion( y OT)?$/i }).last().click()
  await esperar(1000)
  const mensaje = (await p.locator("body").innerText()).match(/Esta mantencion tiene 1 OT con trabajo o costos[^\n]*/)?.[0] || ""
  console.log(`  ${ancho.padEnd(8)} eliminar con una OT en curso: «${aviso}» · bloquea ${bloquea} · «${mensaje.slice(0, 90)}» · escrituras ${escrituras.length - n0}`)
  if (!bloquea || !/anulalas primero/.test(mensaje) || escrituras.length !== n0) falla(`bloquear: ${bloquea}, «${mensaje}», ${escrituras.length - n0} escrituras`)
  await p.keyboard.press("Escape")
  await esperar(500)
  await ir("/app/company-001/mantenciones")
  await p.locator(".maintenance-navigation-bar").waitFor({ timeout: 20000 })
  await p.locator("tr", { hasText: "KXSG70 - 31 - TF" }).getByRole("button", { name: /Ver planes/ }).first().click()
  await esperar(700)
  await borrarPlan("Cambio de aceite y filtros")
  const destinos = await modal().locator('[data-prueba^="eliminar-plan-ot-"]').evaluateAll((xs) => xs.map((x) => `${x.getAttribute("data-prueba").replace("eliminar-plan-ot-", "")}: ${x.innerText.replace(/\s+/g, " ")}`))
  await p.getByRole("button", { name: /^Eliminar mantencion( y OT)?$/i }).last().click()
  await esperar(1500)
  const borrado = escrituras.find((e) => e.metodo === "DELETE" && /\/api\/maintenance-plans\/72/.test(e.ruta))
  console.log(`  ${ancho.padEnd(8)} eliminar con programada y finalizada: ${JSON.stringify(destinos)} · DELETE ${borrado?.ruta}`)
  if (!destinos.some((d) => /^eliminar: OT-12/.test(d)) || !destinos.some((d) => /^conservar: OT-15.*Se conserva en el historial/.test(d))) falla(`destinos: ${JSON.stringify(destinos)}`)
  if (!borrado || !/conOrdenes=true/.test(borrado.ruta)) falla(`no se mando el borrado con sus OT (${JSON.stringify(borrado)})`)
} catch (e) {
  await p.screenshot({ path: `/salida/falla-${ancho}.png` }).catch(() => {})
  falla(String(e.message).split("\n").slice(0, 12).join(" | "))
}
if (erroresDePagina.length) falla(erroresDePagina.join(" | "))
await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK mantenciones_lectura_eliminar")
