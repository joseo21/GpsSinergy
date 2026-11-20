import assert from "node:assert/strict"
import test from "node:test"

import {
  buildCostBreakdown,
  buildFleetRows,
  buildMaintenanceSummary,
  buildTypeRank,
  formatReading,
  formatRemaining,
  getPlanStatus,
  sortPlansByUrgency,
  typeRankOf,
} from "./formatoMantencionesActual.js"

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

test("the fleet register lists every vehicle, including those with no plan at all", () => {
  // Era el error: listar planes dejaba la pantalla en blanco hasta que
  // alguien cargara el primero. Un camion sin plan es informacion.
  const filas = buildFleetRows(
    [
      { id: "1", name: "Camión 1", patente: "AA-10" },
      { id: "2", name: "Camión 2", patente: "BB-20" },
    ],
    [plan("al-dia", { assetId: "1", remaining: 5000 })],
  )

  assert.equal(filas.length, 2)

  const sinPlan = filas.find((fila) => fila.assetId === "2")

  assert.equal(sinPlan.status, "sin-configurar")
  assert.equal(sinPlan.planCount, 0)
  assert.equal(sinPlan.nextPlan, null)
})

test("each vehicle shows its worst status, not its best", () => {
  // Tener la revision tecnica al dia no arregla que los frenos esten
  // vencidos: el equipo esta vencido.
  const [fila] = buildFleetRows(
    [{ id: "1", name: "Camión 1" }],
    [
      plan("al-dia", { assetId: "1", name: "Revisión técnica", remaining: 300 }),
      plan("vencida", { assetId: "1", name: "Frenos", remaining: -800 }),
    ],
  )

  assert.equal(fila.status, "vencida")
  assert.equal(fila.planCount, 2)
  assert.equal(fila.nextPlan.name, "Frenos")
})

test("the fleet is sorted by urgency, and vehicles with no plan go last", () => {
  const filas = buildFleetRows(
    [
      { id: "1", name: "Sin nada" },
      { id: "2", name: "Al día" },
      { id: "3", name: "Vencido" },
    ],
    [
      plan("al-dia", { assetId: "2", remaining: 900 }),
      plan("vencida", { assetId: "3", remaining: -100 }),
    ],
  )

  assert.deepEqual(
    filas.map((fila) => fila.assetName),
    ["Vencido", "Al día", "Sin nada"],
  )
})

test("a plan whose vehicle is no longer visible is not silently dropped", () => {
  // Alcance distinto o equipo dado de baja: el plan existe y hay que
  // poder verlo, no hacerlo desaparecer del tablero.
  const filas = buildFleetRows([], [plan("vencida", { assetId: "9", assetName: "Fantasma" })])

  assert.equal(filas.length, 1)
  assert.equal(filas[0].assetName, "Fantasma")
})

test("el orden del catalogo desempata, pero no le gana a un vencimiento", () => {
  const rangos = buildTypeRank([
    { id: "frenos", name: "Frenos" },
    { id: "aceite", name: "Aceite" },
  ])
  const base = { criterion: "odometro", remaining: 500 }
  const aceite = { id: "1", name: "Aceite", typeId: "aceite", status: "al-dia", ...base }
  const frenos = { id: "2", name: "Frenos", typeId: "frenos", status: "al-dia", ...base }
  const aceiteVencido = { ...aceite, id: "3", status: "vencida", remaining: -100 }

  // A igual estado y mismo restante, manda el orden que eligio la empresa.
  assert.deepEqual(
    sortPlansByUrgency([aceite, frenos], rangos).map((plan) => plan.name),
    ["Frenos", "Aceite"],
  )

  // Pero un vencido va antes que uno al dia aunque la empresa lo haya
  // puesto ultimo: una preferencia no puede tapar un vencimiento.
  assert.deepEqual(
    sortPlansByUrgency([frenos, aceiteVencido], rangos).map((plan) => plan.name),
    ["Aceite", "Frenos"],
  )
})

test("un plan cargado a mano encuentra su lugar por el nombre del tipo", () => {
  const rangos = buildTypeRank([{ id: "aceite", name: "Cambio de aceite" }])

  assert.equal(typeRankOf({ typeId: "aceite" }, rangos), 0)
  assert.equal(typeRankOf({ typeId: null, name: "cambio de aceite" }, rangos), 0)
  assert.equal(typeRankOf({ typeId: null, name: "Otra cosa" }, rangos), Number.POSITIVE_INFINITY)
})
