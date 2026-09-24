import assert from "node:assert/strict"
import test from "node:test"

import { buildPeriodComparison } from "./dailyMileageModel.js"

test("un periodo anterior SIN DATOS no recorrio 0 km", () => {
  /*
   * Con `|| 0` la comparacion mostraba "0 km" como si fuera una
   * medicion, y el delta salia igual al periodo actual entero -- o sea,
   * "creciste 420 km" cuando en realidad no hay con que comparar.
   */
  const r = buildPeriodComparison(
    { totals: { totalKm: 420, moved: 5 } },
    { totals: { totalKm: null, moved: null } },
  )

  assert.equal(r.previousKm, null)
  assert.equal(r.deltaKm, null)
  assert.equal(r.changePercent, null)
  assert.equal(r.comparable, false)
})

test("y tampoco si el campo directamente no viene", () => {
  const r = buildPeriodComparison({ totals: { totalKm: 420 } }, { totals: {} })

  assert.equal(r.previousKm, null)
  assert.equal(r.comparable, false)
})

test("un periodo anterior que de verdad recorrio 0 km SI es comparable", () => {
  // Cero es una medicion legitima: el vehiculo estuvo parado toda la
  // semana. Hay que poder distinguirlo de no tener datos.
  const r = buildPeriodComparison(
    { totals: { totalKm: 420, moved: 5 } },
    { totals: { totalKm: 0, moved: 0 } },
  )

  assert.equal(r.previousKm, 0)
  assert.equal(r.deltaKm, 420)
  assert.equal(r.comparable, true)
  assert.equal(r.changePercent, null, "sin base no hay porcentaje, pero si hay delta")
})

test("dos periodos con datos comparan como siempre", () => {
  const r = buildPeriodComparison(
    { totals: { totalKm: 420, moved: 5 } },
    { totals: { totalKm: 300, moved: 4 } },
  )

  assert.equal(r.deltaKm, 120)
  assert.equal(Math.round(r.changePercent), 40)
  assert.equal(r.comparable, true)
})
