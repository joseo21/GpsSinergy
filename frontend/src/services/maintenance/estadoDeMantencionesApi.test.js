/*
 * LA TRADUCCION DE NUESTRA API A SU ESTADO (etapa 1, 20-11-2026). Lo que se
 * puede equivocar en silencio: un plan que no calza con su vehiculo (no
 * aparece), una OT con el estado equivocado, o un dato inventado donde la API
 * no trae nada.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { estadoComoSuyo, ordenComoSuya, planComoSuyo, tiposComoSuyos } from "./estadoDeMantencionesApi.js"

const TIPOS = [
  { id: "cambio-aceite", name: "Cambio de aceite y filtros", criterion: "odometro", system: true, customOrder: 2 },
  { id: "revision-tecnica", name: "Revision tecnica", criterion: "fecha", system: true, customOrder: 1 },
  { id: "t-9", name: "Correa", criterion: "horometro", system: false, customOrder: null },
]

test("los tipos: en el orden de la empresa, con su criterio y su origen", () => {
  const t = tiposComoSuyos(TIPOS)
  assert.deepEqual(t.maintenanceTypes, ["Revision tecnica", "Cambio de aceite y filtros", "Correa"])
  assert.equal(t.maintenanceTypeReadingSources["Correa"], "Horometro")
  assert.equal(t.maintenanceTypeReadingSources["Revision tecnica"], "Fecha/Hora")
  assert.equal(t.maintenanceTypeOrigins["Correa"], "custom")
  assert.equal(t.maintenanceTypeOrigins["Cambio de aceite y filtros"], "factory")
})

test("un plan por kilometraje calza con SU activo y vence en base + intervalo", () => {
  const p = planComoSuyo(
    { id: 7, companyId: "company-001", assetId: "asset-6", assetPatente: "ABCD11", typeId: "cambio-aceite",
      name: "Aceite", criterion: "odometro", interval: 10000, warning: 1000, baseValue: 150000,
      baseDate: "2026-10-01T15:00:00+00:00", baseManual: false, notes: "" },
    new Map(TIPOS.map((t) => [t.id, t.name])),
  )
  assert.equal(p.id, "7")
  assert.equal(p.vehicleId, "asset-6", "el id del ACTIVO, el mismo de la lista de flota")
  assert.equal(p.type, "Cambio de aceite y filtros")
  assert.equal(p.readingSourceLabel, "Odometro")
  assert.equal(p.lastReading, 150000)
  assert.equal(p.nextDueReading, 160000)
  assert.equal(p.planReading, null, "sin lectura del plan: null, no la del vehiculo inventada")
})

test("la lectura del plan viaja con su fuente en palabras", () => {
  const p = planComoSuyo({ id: 9, assetId: "asset-4", typeId: "t-9", name: "Filtro", criterion: "horometro",
    interval: 450, warning: 50, baseValue: 1000, baseDate: "2026-11-10T11:00:00Z",
    readingOrigin: "encendido", planReading: 1003.5, cycle: 2, version: 3 })
  assert.equal(p.planReading, 1003.5)
  assert.equal(p.readingOriginLabel, "motor encendido, hasta ayer")
  assert.equal(p.cycle, 2)
  assert.equal(p.version, 3)
  const t = planComoSuyo({ id: 8, assetId: "asset-1", criterion: "odometro", interval: 1, warning: 0, baseValue: 1,
    baseDate: "2026-01-01T00:00:00Z", readingOrigin: "can", planReading: 906280 })
  assert.equal(t.readingOriginLabel, "del tablero (CAN)")
})

test("un plan por fecha usa el dia de la base y vence en base + dias", () => {
  const p = planComoSuyo({ id: 1, assetId: "asset-2", typeId: "revision-tecnica", name: "RT", criterion: "fecha",
    interval: 365, warning: 30, baseValue: null, baseDate: "2026-01-15T03:00:00+00:00" })
  assert.equal(p.readingSourceLabel, "Fecha/Hora")
  assert.equal(p.lastReading, "2026-01-15")
  assert.equal(p.nextDueDate, "2027-01-15")
})

test("una OT: estado y prioridad en sus palabras, y nada inventado", () => {
  const o = ordenComoSuya({ id: 3, number: 12, assetId: "asset-6", planId: 7, title: "Aceite", status: "en-espera",
    priority: "critica", assignedTo: "", workshop: "", scheduledFor: null })
  assert.equal(o.id, "OT-12", "su pantalla muestra el numero de la empresa")
  assert.equal(o.dbId, "3")
  assert.equal(o.status, "waiting")
  assert.equal(o.priority, "Alta", "su diseño no tiene «critica»")
  assert.equal(o.maintenancePlanId, "7")
  assert.equal(o.owner, "", "sin responsable no se inventa uno")
  assert.equal(o.scheduledDate, "", "sin fecha limite no se inventa una")
  const conLimite = ordenComoSuya({ id: 5, number: 3, assetId: "asset-1", status: "programada", priority: "media",
    scheduledFor: "2026-11-20", dueDate: "2026-11-30", scheduledTime: "09:30", createdAt: "2026-11-19T12:00:00Z", version: 2 })
  assert.equal(conLimite.scheduledDate, "2026-11-30", "su `scheduledDate` es la fecha LIMITE")
  assert.equal(conLimite.plannedStartDate, "2026-11-20", "y la planificada va aparte")
  assert.equal(conLimite.scheduledTime, "09:30")
  assert.equal(conLimite.createdAt, "2026-11-19T12:00:00Z")
  assert.equal(o.estimatedCost, "")
})

test("el estado completo: la empresa en cada fila, el plan con OT abierta queda «active», costos solo de cerradas", () => {
  const e = estadoComoSuyo({
    empresa: "company-001",
    tipos: TIPOS,
    planes: [{ id: 7, assetId: "asset-6", typeId: "cambio-aceite", name: "Aceite", criterion: "odometro",
      interval: 10000, warning: 1000, baseValue: 1, baseDate: "2026-10-01T00:00:00Z" }],
    ordenes: [
      { id: 3, assetId: "asset-6", planId: 7, title: "Aceite", status: "programada", priority: "media" },
      { id: 4, number: 7, assetId: "asset-6", planId: null, title: "Neumaticos", status: "finalizada", priority: "baja",
        closedAt: "2026-11-02T14:00:00Z", workshop: "Taller Sur", itemCount: 2 },
    ],
    itemsPorOrden: new Map([["4", [
      { type: "mano-obra", total: 50000, document: "F-12" },
      { type: "repuesto", total: 120000, document: "" },
    ]]]),
  })
  assert.equal(e.manualMaintenancePlans[0].companyId, "company-001")
  assert.equal(e.extraWorkOrders[1].companyId, "company-001")
  assert.deepEqual(e.maintenancePlanOrderStates, { 7: "active" })
  assert.equal(e.extraCostRows.length, 1)
  assert.equal(e.extraCostRows[0].orderId, "OT-7", "el costo se une a la OT por el id que su pantalla usa")
  assert.equal(e.extraCostRows[0].labor, "$ 50.000")
  assert.equal(e.extraCostRows[0].parts, "$ 120.000")
  assert.equal(e.extraCostRows[0].total, "$ 170.000")
  assert.equal(e.extraCostRows[0].invoice, "F-12")
})
