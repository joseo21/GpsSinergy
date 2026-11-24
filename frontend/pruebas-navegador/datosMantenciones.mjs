/*
 * LA API DE MANTENCIONES SIMULADA, de solo lectura, con una flota que tiene
 * de todo (24-11-2026): planes al dia, proximos y vencidos por km, horas y
 * fecha, un vehiculo sin planes, OT abiertas y cerradas con costos,
 * ejecucion y evidencia. La usan mantenciones_exportaciones.mjs y
 * mantenciones_anchos.mjs; las pruebas que ESCRIBEN tienen la suya.
 */
import { para } from "./datos.mjs"

const NOMBRES = { 1: "BHVR49 - 25 - TF", 2: "KXSG70 - 31 - TF", 3: "TCCF15 - 40 - RAMPLA" }

const plan = (id, asset, nombre, extra) => ({
  id, assetId: `asset-${asset}`, assetName: NOMBRES[asset], assetPatente: "",
  typeId: "cambio-aceite", name: nombre, criterion: "odometro", interval: 10000, warning: 1000, baseValue: 140000,
  baseDate: "2026-09-01T15:00:00+00:00", baseManual: false, notes: "", readingOrigin: "equipo", planReading: 155000,
  cycle: 1, version: 1, status: "vencida", ...extra,
})
const orden = (id, numero, asset, planId, estado, extra = {}) => ({
  id, number: numero, assetId: `asset-${asset}`, assetName: NOMBRES[asset], assetPatente: "", planId, title: `Trabajo ${numero}`,
  description: "", status: estado, priority: "media", assignedTo: "Pedro Soto", workshop: "Taller Norte",
  scheduledFor: "2026-11-25", startedAt: estado === "programada" ? null : "2026-11-20T12:00:00+00:00",
  closedAt: estado === "finalizada" ? "2026-11-21T18:30:00+00:00" : null,
  notes: "", total: 0, itemCount: 0, createdAt: "2026-11-19T12:00:00+00:00", dueDate: "2026-11-28", scheduledTime: null,
  waitingReason: "", version: 2, cancellationReason: "", estimatedLabor: 30000, estimatedParts: 50000, estimatedOther: null,
  history: [{ action: "creada", detail: "", at: "2026-11-19T12:00:00+00:00", by: "Ana Rojas" }], ...extra,
})

export const estadoDeMantenciones = () => ({
  tipos: [
    { id: "cambio-aceite", name: "Cambio de aceite y filtros", criterion: "odometro", interval: 10000, warning: 1000, companyId: null, system: true, version: 1, copyOf: null, customOrder: 1 },
    { id: "revision-tecnica", name: "Revision tecnica", criterion: "fecha", interval: 365, warning: 30, companyId: null, system: true, version: 1, copyOf: null, customOrder: 2 },
    { id: "motor", name: "Servicio de motor", criterion: "horometro", interval: 500, warning: 50, companyId: null, system: true, version: 1, copyOf: null, customOrder: 3 },
  ],
  planes: [
    plan("71", 1, "Cambio de aceite y filtros", { baseValue: 150000, planReading: 155000, status: "al-dia" }),
    plan("72", 2, "Cambio de aceite y filtros", { baseValue: 140000, planReading: 152000, status: "vencida" }),
    plan("73", 2, "Revision tecnica", { typeId: "revision-tecnica", criterion: "fecha", interval: 365, warning: 30,
      baseValue: null, baseDate: "2025-12-10T15:00:00+00:00", status: "proxima", readingOrigin: "fecha", planReading: null }),
    plan("74", 1, "Servicio de motor", { typeId: "motor", criterion: "horometro", interval: 500, warning: 50,
      baseValue: 4200, planReading: 4650, status: "proxima", readingOrigin: "motor" }),
  ],
  ordenes: [
    orden("41", 12, 2, "72", "en-proceso"),
    orden("42", 11, 1, "71", "finalizada", { total: 85000, itemCount: 2, closedBy: "Pedro Soto", workPerformed: "Cambio de aceite",
      closingReading: 150000, evidence: [{ storageId: "ev-1", name: "factura.pdf", size: 2048, type: "application/pdf" }] }),
  ],
  items: {
    42: [
      { id: "1", type: "mano-obra", description: "Mano de obra", quantity: 1, unitPrice: 35000, total: 35000, document: "F-77", date: "2026-11-21" },
      { id: "2", type: "repuesto", description: "Repuestos", quantity: 1, unitPrice: 50000, total: 50000, document: "F-77", date: "2026-11-21" },
    ],
  },
})

/** Instala la API simulada en `ctx`. Anota en `escrituras` todo lo que no sea GET. */
export const instalarApiDeMantenciones = async (ctx, BASE, estado = estadoDeMantenciones(), escrituras = []) => {
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", async (r) => {
    const q = r.request()
    const url = new URL(q.url())
    const ruta = url.pathname
    const json = (c, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(c) })
    if (q.method() !== "GET" && !/auth\//.test(ruta)) escrituras.push({ metodo: q.method(), ruta })
    if (ruta === "/api/assets") {
      return json(para(q.url(), q.postData()).filter((a) => NOMBRES[a.id]).map((a) => ({ ...a, id: `asset-${a.id}`, dbId: Number(a.id),
        applicationId: "app-001", vehiculo: NOMBRES[a.id], patente: null, assetType: a.id === "3" ? "trailer" : "truck",
        odometer: { 1: 151234.5, 2: 152800, 3: 98000 }[a.id], engineHours: { 1: 4620, 2: null, 3: null }[a.id] })))
    }
    if (ruta === "/api/maintenance-plan-types") return json(estado.tipos)
    if (ruta === "/api/maintenance-plans") return json(estado.planes)
    if (ruta === "/api/maintenance-work-orders") return json(estado.ordenes)
    const it = ruta.match(/^\/api\/maintenance-work-orders\/([^/]+)\/items$/)
    if (it) return json(estado.items[it[1]] || [])
    const ev = ruta.match(/^\/api\/maintenance-evidence\/([^/]+)\/enlace$/)
    if (ev) return json({ url: `${BASE}/firmado/${ev[1]}`, name: "factura.pdf" })
    return json(para(q.url(), q.postData()))
  })
  return { estado, escrituras }
}
