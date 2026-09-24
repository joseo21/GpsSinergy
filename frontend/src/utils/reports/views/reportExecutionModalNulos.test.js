import assert from "node:assert/strict"
import test from "node:test"

import {
  buildTripPreviewSummary,
  formatTripDuration,
  getTripRowDurationMs,
} from "./reportExecutionModalUtils.js"

const viaje = (inicio, fin) => ({ routeTrip: { startTimestamp: inicio, endTimestamp: fin } })

test("un viaje sin hora de inicio no dura 56 anos", () => {
  /*
   * `new Date(x || 0)` daba el 1-1-1970 y la resta contra una fecha real
   * informaba 497.292,5 horas. No es un redondeo feo: es un dato
   * inventado que ademas parece creible como error de otra cosa.
   */
  assert.equal(getTripRowDurationMs(viaje(null, "2026-09-24T12:30:00Z")), null)
  assert.equal(getTripRowDurationMs(viaje(undefined, "2026-09-24T12:30:00Z")), null)
})

test("ni sin hora de fin, ni sin ninguna de las dos", () => {
  assert.equal(getTripRowDurationMs(viaje("2026-09-24T10:00:00Z", null)), null)
  assert.equal(getTripRowDurationMs(viaje(null, null)), null)
  assert.equal(getTripRowDurationMs({}), null)
})

test("un viaje completo sigue dando lo mismo que antes", () => {
  const ms = getTripRowDurationMs(viaje("2026-09-24T10:00:00Z", "2026-09-24T12:30:00Z"))

  assert.equal(ms, 2.5 * 3600 * 1000)
  assert.equal(formatTripDuration(ms), "2 h 30 min")
})

test("cero minutos ES una duracion, y se distingue de no saber", () => {
  const cero = getTripRowDurationMs(viaje("2026-09-24T10:00:00Z", "2026-09-24T10:00:00Z"))

  assert.equal(cero, 0)
  assert.equal(formatTripDuration(cero), "0 min")
  assert.equal(formatTripDuration(null), "-")
})

test("el resumen suma solo lo conocido y dice cuantos faltan", () => {
  const resumen = buildTripPreviewSummary([
    viaje("2026-09-24T10:00:00Z", "2026-09-24T11:00:00Z"),
    viaje(null, "2026-09-24T12:30:00Z"),
  ])

  assert.equal(resumen.durationLabel, "1 h 0 min", "no se inflan 56 anos en el total")
  assert.equal(resumen.tripsWithoutDuration, 1)
})

test("si NINGUN viaje tiene duracion, el total no es 0 min", () => {
  const resumen = buildTripPreviewSummary([viaje(null, null), viaje(null, null)])

  assert.equal(resumen.durationLabel, "-")
  assert.equal(resumen.tripsWithoutDuration, 2)
})
