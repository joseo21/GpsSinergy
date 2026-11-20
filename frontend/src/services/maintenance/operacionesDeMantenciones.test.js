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

test("lo que la etapa 3 no conecta (OT, costos) se devuelve como pendiente, no se pierde", () => {
  const despues = clonar(cargado())
  despues.extraWorkOrders = [{ id: "OT-901" }]
  const { pendiente } = operacionesDeMantenciones(cargado(), despues, ctx)
  assert.deepEqual(pendiente, ["extraWorkOrders"])
})
