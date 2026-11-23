/*
 * DE SU ESTADO A NUESTRAS OPERACIONES (etapa 3). Lo que se puede equivocar en
 * silencio: mandar de mas (un plan sin cambios que se «edita») o de menos.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { estadoComoSuyo } from "./estadoDeMantencionesApi.js"
import { operacionesDeMantenciones, planComoNuestro } from "./operacionesDeMantenciones.js"

const TIPOS = [
  { id: "t1-correa", name: "Correa", criterion: "horometro", system: false, version: 2 },
  { id: "revision-tecnica", name: "Revision tecnica", criterion: "fecha", system: true, version: 1 },
]
const PLANES = [
  { id: "7", assetId: "asset-1", typeId: "t1-correa", name: "Correa", criterion: "horometro", interval: 400,
    warning: 40, baseValue: 1000, baseDate: "2026-11-10T15:00:00+00:00", notes: "", version: 3 },
  { id: "8", assetId: "asset-2", typeId: "revision-tecnica", name: "Revision tecnica", criterion: "fecha", interval: 365,
    warning: 30, baseValue: null, baseDate: "2026-01-15T15:00:00+00:00", notes: "", version: 1 },
]
const cargado = () => estadoComoSuyo({ empresa: "company-001", tipos: TIPOS, planes: PLANES, ordenes: [] })
const ctx = { empresa: "company-001", crudo: { tipos: TIPOS, planes: PLANES } }
const clonar = (x) => JSON.parse(JSON.stringify(x))

test("sin cambios, ninguna operacion: la ida y la vuelta son la misma cosa", () => {
  const { ops, pendiente } = operacionesDeMantenciones(cargado(), clonar(cargado()), ctx)
  assert.deepEqual(ops, [])
  assert.deepEqual(pendiente, [])
})

test("un plan por fecha vuelve con sus dias y su dia base", () => {
  const p = planComoNuestro(cargado().manualMaintenancePlans[1])
  assert.equal(p.criterion, "fecha")
  assert.equal(p.interval, 365)
  assert.equal(p.baseValue, null)
  assert.equal(p.baseDate, "2026-01-15T12:00:00-03:00")
})

test("editar un plan manda SOLO lo que cambio, con la version que se vio", () => {
  const despues = clonar(cargado())
  despues.manualMaintenancePlans[0].intervalValue = 500
  despues.manualMaintenancePlans[0].nextDueReading = 1500
  const { ops } = operacionesDeMantenciones(cargado(), despues, ctx)
  assert.equal(ops.length, 1)
  assert.equal(ops[0].tipo, "plan-editar")
  assert.deepEqual(ops[0].cambios, { interval: 500, version: 3 })
})

test("un plan nuevo se crea con su clave (reintento seguro) y su tipo por nombre", () => {
  const despues = clonar(cargado())
  despues.manualMaintenancePlans.unshift({ id: "maint-extra-99", vehicleId: "asset-1", name: "Correa", type: "Correa",
    readingSourceLabel: "Horometro", intervalValue: "300", alertValue: "30", lastReading: "1200", startDate: "2026-11-20" })
  const { ops } = operacionesDeMantenciones(cargado(), despues, ctx)
  assert.equal(ops.length, 1)
  assert.equal(ops[0].tipo, "plan-crear")
  assert.equal(ops[0].cuerpo.clientKey, "maint-extra-99")
  assert.equal(ops[0].cuerpo.companyId, "company-001")
  assert.deepEqual(ops[0].cuerpo.typeId, { porNombre: "Correa" })
  assert.equal(ops[0].cuerpo.interval, 300)
  assert.equal(ops[0].cuerpo.baseValue, 1200)
})

test("renombrar un tipo es UNA edicion del tipo, y sus planes renombrados se editan", () => {
  const despues = clonar(cargado())
  despues.maintenanceTypes = despues.maintenanceTypes.map((t) => (t === "Correa" ? "Correa de distribucion" : t))
  despues.maintenanceTypeReadingSources["Correa de distribucion"] = despues.maintenanceTypeReadingSources.Correa
  delete despues.maintenanceTypeReadingSources.Correa
  despues.manualMaintenancePlans[0].name = "Correa de distribucion"
  despues.manualMaintenancePlans[0].type = "Correa de distribucion"
  const { ops } = operacionesDeMantenciones(cargado(), despues, ctx)
  assert.deepEqual(ops.map((o) => o.tipo), ["tipo-editar", "plan-editar"], "primero el tipo, despues el plan")
  assert.deepEqual(ops[0], { tipo: "tipo-editar", id: "t1-correa", version: 2, cambios: { name: "Correa de distribucion" }, nombre: "Correa de distribucion" })
})

test("borrar un plan y un tipo", () => {
  const despues = clonar(cargado())
  despues.manualMaintenancePlans = despues.manualMaintenancePlans.slice(1)
  despues.maintenanceTypes = despues.maintenanceTypes.filter((t) => t !== "Correa")
  const { ops } = operacionesDeMantenciones(cargado(), despues, ctx)
  assert.deepEqual(ops.map((o) => [o.tipo, o.id]), [["tipo-borrar", "t1-correa"], ["plan-borrar", "7"]])
})

// ── LAS ORDENES (etapa 4) ────────────────────────────────────────────
const ORDEN = {
  id: "41", number: 12, assetId: "asset-1", assetName: "BHVR49", planId: "7", title: "Correa",
  description: "", status: "programada", priority: "media", assignedTo: "Pedro", workshop: "Taller Norte",
  scheduledFor: "2026-11-25", dueDate: "2026-11-28", scheduledTime: "14:30", notes: "", version: 4,
  estimatedLabor: 45000, estimatedParts: null, estimatedOther: null, history: [
    { action: "creada", detail: "", at: "2026-11-23T12:00:00+00:00", by: "Ana Rojas" },
    { action: "en_espera", detail: "Falta el filtro", at: "2026-11-23T13:00:00+00:00", by: "Ana Rojas" },
    { action: "planificacion", detail: "assignedTo, dueDate", at: "2026-11-23T14:00:00+00:00", by: "Luis Vera" },
  ],
}
const conOrden = () => estadoComoSuyo({ empresa: "company-001", tipos: TIPOS, planes: PLANES, ordenes: [ORDEN] })
const suya = (e) => e.extraWorkOrders.find((o) => o.id === "OT-12")

test("una OT de la API, como la suya: su id visible, el de la base aparte, el historial y lo estimado", () => {
  const o = suya(conOrden())
  assert.equal(o.dbId, "41")
  assert.equal(o.estimatedCost, "$ 45.000")
  assert.equal(o.estimatedLabor, "$ 45.000")
  assert.equal(o.estimatedParts, "", "lo que no se escribio queda vacio, sin inventar")
  assert.deepEqual(o.audit.map((a) => [a.action, a.detail, a.user]), [
    ["OT creada", "", "Ana Rojas"],
    ["OT puesta en espera", "Falta el filtro", "Ana Rojas"],
    ["Planificacion actualizada", "Cambio: responsable, fecha limite.", "Luis Vera"],
  ])
  const { ops, pendiente } = operacionesDeMantenciones(conOrden(), clonar(conOrden()), ctx)
  assert.deepEqual([ops, pendiente], [[], []], "sin cambios, nada")
})

test("una OT nueva se crea con el vehiculo y el plan DESNUDOS, lo escrito y una clave de reintento", () => {
  const despues = clonar(conOrden())
  despues.extraWorkOrders.unshift({
    id: "OT-901", vehicleId: "asset-2", maintenancePlanId: "8", job: "Revision", description: "",
    priority: "Alta", owner: "Pedro", workshop: "Planta revisora", plannedStartDate: "2026-12-01",
    scheduledDate: "", scheduledTime: "", estimatedLabor: "$ 20.000", estimatedParts: "", estimatedOther: "",
    observations: "", status: "scheduled", createdAt: "2026-11-23T15:00:00.000Z",
  })
  despues.maintenancePlanOrderStates = { ...despues.maintenancePlanOrderStates, 8: "active" }
  const { ops, pendiente } = operacionesDeMantenciones(conOrden(), despues, ctx)
  assert.deepEqual(pendiente, [], "marcar el plan como «con OT» lo deriva la API: no es pendiente")
  assert.equal(ops.length, 1)
  assert.equal(ops[0].tipo, "orden-crear")
  assert.deepEqual(ops[0].cuerpo, {
    companyId: "company-001", assetId: "2", planId: "8", title: "Revision", description: "", priority: "alta",
    assignedTo: "Pedro", workshop: "Planta revisora", scheduledFor: "2026-12-01", dueDate: null, scheduledTime: null,
    notes: "", estimatedLabor: 20000, estimatedParts: null, estimatedOther: null,
    clientKey: "OT-901-2026-11-23T15:00:00.000Z",
  })
})

test("cada accion sobre una OT es UN cambio con su version: iniciar, esperar con motivo, anular con motivo", () => {
  const casos = [
    [{ status: "in-progress" }, { status: "en-proceso" }],
    [{ status: "waiting", waitingReason: " Falta el filtro " }, { status: "en-espera", waitingReason: "Falta el filtro" }],
    [{ status: "cancelled", cancellationReason: "No va", deletedAt: "x", audit: [{ action: "OT anulada" }] },
      { status: "cancelada", cancellationReason: "No va" }],
    [{ owner: "Luis", scheduledDate: "2026-11-30" }, { assignedTo: "Luis", dueDate: "2026-11-30" }],
  ]
  for (const [cambio, esperado] of casos) {
    const despues = clonar(conOrden())
    Object.assign(suya(despues), cambio)
    const { ops, pendiente } = operacionesDeMantenciones(conOrden(), despues, ctx)
    assert.deepEqual(pendiente, [])
    assert.deepEqual(ops, [{ tipo: "orden-editar", id: "41", cambios: { ...esperado, version: 4 }, nombre: "OT-12" }])
  }
})

test("eliminar una OT sin uso va por DELETE con su version; con su plan, la elimina el plan", () => {
  const despues = clonar(conOrden())
  Object.assign(suya(despues), { status: "cancelled", deletedAt: "x", audit: [{ action: "OT eliminada" }] })
  assert.deepEqual(operacionesDeMantenciones(conOrden(), despues, ctx).ops,
    [{ tipo: "orden-borrar", id: "41", version: 4, nombre: "OT-12" }])

  const conPlan = clonar(conOrden())
  conPlan.manualMaintenancePlans = conPlan.manualMaintenancePlans.filter((p) => p.id !== "7")
  Object.assign(suya(conPlan), { deletedAt: "x", deletedWithPlanId: "7" })
  assert.deepEqual(operacionesDeMantenciones(conOrden(), conPlan, ctx).ops.map((o) => [o.tipo, o.id, o.conOrdenes]),
    [["plan-borrar", "7", true]])
})

test("lo que la etapa 4 no conecta (cerrar, costos, renovar) se devuelve como pendiente, no se pierde", () => {
  const cerrar = clonar(conOrden())
  suya(cerrar).status = "finished"
  assert.deepEqual(operacionesDeMantenciones(conOrden(), cerrar, ctx).pendiente, ["cierre"])
  const costo = clonar(conOrden())
  costo.extraCostRows = [{ id: "cost-extra-1" }]
  assert.deepEqual(operacionesDeMantenciones(conOrden(), costo, ctx).pendiente, ["extraCostRows"])
  const renovar = clonar(conOrden())
  renovar.maintenancePlanOrderStates = { 7: { status: "pending-renewal" } }
  assert.deepEqual(operacionesDeMantenciones(conOrden(), renovar, ctx).pendiente, ["maintenancePlanOrderStates"])
})
