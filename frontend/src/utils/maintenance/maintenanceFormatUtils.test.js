import assert from "node:assert/strict"
import test from "node:test"

import {
  buildCostBreakdown,
  buildMaintenanceSummary,
  formatReading,
  formatRemaining,
  getPlanStatus,
  sortPlansByUrgency,
} from "./maintenanceFormatUtils.js"

const plan = (status, extra = {}) => ({
  id: String(Math.random()),
  assetId: "asset-1",
  status,
  criterion: "odometro",
  ...extra,
})

test("formatRemaining distinguishes overdue from pending, not just by colour", () => {
  assert.equal(formatRemaining(800, "odometro"), "Faltan 800 km")
  assert.equal(formatRemaining(-800, "odometro"), "Vencido hace 800 km")
  assert.equal(formatRemaining(15, "fecha"), "Faltan 15 días")
  assert.equal(formatRemaining(-3, "fecha"), "Vencido hace 3 días")
  assert.equal(formatRemaining(12.5, "horometro"), "Faltan 12,5 h")
})

test("no reading is said as such, never as zero or as up to date", () => {
  // Es la distincion que el prototipo no hacia: un equipo que no reporta
  // no esta al dia, esta sin poder evaluarse.
  assert.equal(formatRemaining(null, "odometro"), "Sin lectura")
  assert.equal(formatRemaining(undefined, "odometro"), "Sin lectura")
  assert.equal(formatReading(null, "odometro"), "-")
  assert.equal(getPlanStatus("sin-lectura").label, "Sin lectura")
})

test("formatReading uses the unit of the criterion", () => {
  assert.equal(formatReading(95094, "odometro"), "95.094 km")
  assert.equal(formatReading(19.2, "horometro"), "19,2 h")
})

test("an unknown status never crashes the screen", () => {
  assert.equal(getPlanStatus("lo-que-sea").id, "sin-configurar")
  assert.equal(getPlanStatus(undefined).id, "sin-configurar")
})

test("the summary counts plans, not vehicles", () => {
  // Un camion con la revision al dia y los frenos vencidos tiene que
  // aparecer en las dos cuentas: esconder lo segundo detras de un estado
  // por equipo es justo lo que no hay que hacer.
  const resumen = buildMaintenanceSummary(
    [
      plan("al-dia", { assetId: "asset-1" }),
      plan("vencida", { assetId: "asset-1" }),
      plan("sin-lectura", { assetId: "asset-2" }),
    ],
    [],
  )

  assert.equal(resumen.plans, 3)
  assert.equal(resumen.assets, 2)
  assert.equal(resumen.byStatus["al-dia"], 1)
  assert.equal(resumen.byStatus.vencida, 1)
  assert.equal(resumen.byStatus["sin-lectura"], 1)
})

test("the summary only counts cost that is already closed", () => {
  const resumen = buildMaintenanceSummary(
    [],
    [
      { status: "finalizada", total: 42000 },
      { status: "en-proceso", total: 99000 },
      { status: "programada", total: 0 },
    ],
  )

  assert.equal(resumen.openOrders, 2)
  assert.equal(resumen.closedCost, 42000)
})

test("plans are sorted by urgency, and by how long overdue within it", () => {
  const ordenados = sortPlansByUrgency([
    plan("al-dia", { remaining: 5000 }),
    plan("vencida", { remaining: -100 }),
    plan("sin-lectura", { remaining: null }),
    plan("vencida", { remaining: -900 }),
    plan("proxima", { remaining: 400 }),
  ])

  assert.deepEqual(
    ordenados.map((item) => [item.status, item.remaining]),
    [
      ["vencida", -900],
      ["vencida", -100],
      ["proxima", 400],
      ["sin-lectura", null],
      ["al-dia", 5000],
    ],
  )
})

test("cost breakdown groups by type and drops what has no cost", () => {
  const desglose = buildCostBreakdown([
    { type: "repuesto", quantity: 2, unitPrice: 8500 },
    { type: "mano-obra", quantity: 1, unitPrice: 25000 },
    { type: "repuesto", quantity: 1, unitPrice: 3000 },
    { type: "inventado", quantity: 1, unitPrice: 500 },
  ])

  assert.deepEqual(
    desglose.map((item) => [item.id, item.total]),
    [
      ["repuesto", 20000],
      ["mano-obra", 25000],
      ["otro", 500],
    ],
  )
})
