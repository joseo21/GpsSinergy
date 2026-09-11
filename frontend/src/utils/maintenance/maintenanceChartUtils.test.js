import assert from "node:assert/strict"
import test from "node:test"

import {
  STATUS_CHART_COLORS,
  buildCostByAsset,
  buildDashboardKpis,
  buildFleetComposition,
  buildMonthlyCost,
} from "./maintenanceChartUtils.js"

const fila = (status) => ({ assetId: String(Math.random()), status })

const orden = (extra = {}) => ({
  id: String(Math.random()),
  status: "finalizada",
  total: 0,
  assetName: "Camión 1",
  ...extra,
})

test("fleet composition drops empty states instead of drawing zero segments", () => {
  const serie = buildFleetComposition([fila("vencida"), fila("al-dia"), fila("al-dia")])

  assert.deepEqual(
    serie.map((item) => [item.id, item.value]),
    [
      ["vencida", 1],
      ["al-dia", 2],
    ],
  )
  // Nada de "proxima: 0": un segmento de cero no se ve y ensucia la leyenda.
  assert.equal(
    serie.some((item) => item.value === 0),
    false,
  )
})

test("fleet composition keeps the urgency order, worst first", () => {
  const serie = buildFleetComposition([
    fila("al-dia"),
    fila("sin-configurar"),
    fila("vencida"),
    fila("proxima"),
  ])

  assert.deepEqual(
    serie.map((item) => item.id),
    ["vencida", "proxima", "al-dia", "sin-configurar"],
  )
})

test("every status has a colour and none repeats", () => {
  const colores = Object.values(STATUS_CHART_COLORS)

  assert.equal(colores.length, new Set(colores).size)
  assert.equal(STATUS_CHART_COLORS.vencida, "#d03b3b")
  assert.equal(STATUS_CHART_COLORS["al-dia"], "#0ca30c")
})

test("monthly cost counts closed orders only, by their closing date", () => {
  const hoy = new Date("2026-09-15T12:00:00Z")
  const serie = buildMonthlyCost(
    [
      orden({ closedAt: "2026-09-02T10:00:00Z", total: 42000 }),
      orden({ closedAt: "2026-08-20T10:00:00Z", total: 15000 }),
      // Abierta: todavia puede sumar repuestos, no entra.
      orden({ status: "en-proceso", closedAt: null, total: 99000 }),
      // Finalizada sin fecha de cierre: no se sabe en que mes va.
      orden({ closedAt: null, total: 5000 }),
    ],
    { months: 3, today: hoy },
  )

  assert.deepEqual(
    serie.map((mes) => [mes.label, mes.value]),
    [
      ["jul", 0],
      ["ago", 15000],
      ["sep", 42000],
    ],
  )
})

test("months with no spend are zero, never missing", () => {
  // Un hueco en una serie de tiempo se lee como "no hay dato", que es
  // otra cosa que "no se gasto".
  const serie = buildMonthlyCost([], { months: 4, today: new Date("2026-09-15T12:00:00Z") })

  assert.equal(serie.length, 4)
  assert.deepEqual(
    serie.map((mes) => mes.value),
    [0, 0, 0, 0],
  )
})

test("cost by asset folds the tail into Otros instead of growing bars", () => {
  const ordenes = ["A", "B", "C", "D", "E", "F", "G", "H"].map((nombre, indice) => {
    return orden({ assetName: nombre, total: (8 - indice) * 1000 })
  })

  const serie = buildCostByAsset(ordenes, { top: 3 })

  assert.deepEqual(
    serie.map((item) => [item.label, item.value]),
    [
      ["A", 8000],
      ["B", 7000],
      ["C", 6000],
      ["Otros (5)", 5000 + 4000 + 3000 + 2000 + 1000],
    ],
  )
})

test("cost by asset ignores orders with no cost", () => {
  const serie = buildCostByAsset([
    orden({ assetName: "A", total: 0 }),
    orden({ assetName: "B", total: 100 }),
  ])

  assert.deepEqual(
    serie.map((item) => item.label),
    ["B"],
  )
})

test("the dashboard leads with what forces action today", () => {
  const hoy = new Date("2026-09-15T12:00:00Z")
  const kpis = buildDashboardKpis(
    [fila("vencida"), fila("vencida"), fila("proxima"), fila("sin-configurar"), fila("al-dia")],
    [
      orden({ status: "en-proceso" }),
      orden({ status: "programada" }),
      orden({ closedAt: "2026-09-03T10:00:00Z", total: 30000 }),
      orden({ closedAt: "2026-07-03T10:00:00Z", total: 70000 }),
    ],
    { today: hoy },
  )

  assert.equal(kpis.overdue, 2)
  assert.equal(kpis.dueSoon, 1)
  assert.equal(kpis.unconfigured, 1)
  assert.equal(kpis.openOrders, 2)
  // Solo lo cerrado ESTE mes: los $70.000 de julio no cuentan.
  assert.equal(kpis.monthCost, 30000)
  assert.equal(kpis.fleetSize, 5)
})
