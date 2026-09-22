import assert from "node:assert/strict"
import test from "node:test"

import { buildItineraryResult } from "./itineraryData.js"

/* Un punto cada `minuto`, moviendose hacia el este si `speed` > 0. */
const punto = (minuto, speed, metros) => ({
  timestamp: `2026-09-22T12:${String(minuto).padStart(2, "0")}:00`,
  lat: -39.846,
  lng: -72.81 + metros / 85000,
  speed,
})

test("una lectura aislada en cero no es una parada", () => {
  /*
   * Contar las filas con velocidad cero daba "17 paradas" en un viaje con
   * una sola detencion real: un semaforo, un rebote del GPS o un reporte
   * justo al frenar sumaban una parada cada uno.
   */
  const puntos = [
    punto(0, 100, 0),
    punto(1, 0, 1600), // frenada de un minuto
    punto(2, 100, 3200),
    punto(3, 0, 4800), // otra
    punto(4, 100, 6400),
  ]

  assert.equal(buildItineraryResult({ asset: {}, points: puntos }).summary.stopsCount, 0)
})

test("una secuencia detenida de 10 minutos o mas si es una parada", () => {
  const puntos = [
    punto(0, 100, 0),
    ...Array.from({ length: 13 }, (_, i) => punto(1 + i, 0, 1600)),
    punto(20, 100, 3200),
  ]

  const { summary } = buildItineraryResult({ asset: {}, points: puntos })

  assert.equal(summary.stopsCount, 1)
  assert.ok(summary.stops[0].minutes >= 10, `duro ${summary.stops[0].minutes} min`)
})

test("el umbral es el mismo que usa el informe de recorrido", () => {
  assert.equal(buildItineraryResult({ asset: {}, points: [] }).summary.stopsMinMinutes, 10)
})

test("dos lecturas con la misma hora son una sola", () => {
  // El equipo reenvia el paquete y la fila salia repetida en el CSV.
  const repetido = punto(5, 0, 1600)
  const { rows, summary } = buildItineraryResult({
    asset: {},
    points: [punto(0, 100, 0), repetido, { ...repetido }, punto(10, 100, 3200)],
  })

  assert.equal(rows.length, 3)
  assert.equal(summary.pointsCount, 3)
  assert.deepEqual(
    rows.map((fila) => fila.timeLabel),
    [...new Set(rows.map((fila) => fila.timeLabel))],
  )
})

test("la eficiencia calla hasta que el recorrido alcance", () => {
  /*
   * En las primeras filas el numero salta de 5 a 50 km/L: un litro de
   * mas o de menos sobre dos kilometros cambia todo. Una columna que
   * arranca dando disparates entrena a no mirarla.
   */
  const conConsumo = (minuto, metros, litros) => ({
    ...punto(minuto, 100, metros),
    "io:can_fuel_consumed": litros,
  })

  const { rows, summary } = buildItineraryResult({
    asset: { assetType: "truck" },
    points: [
      conConsumo(0, 0, 500),
      conConsumo(5, 8000, 502.5), // 8 km: todavia no
      conConsumo(20, 40000, 512.5), // 40 km: ya se puede
    ],
  })

  assert.equal(rows[0].fuelEfficiencyKmL, null)
  assert.equal(rows[1].fuelEfficiencyKmL, null)
  assert.ok(rows[2].fuelEfficiencyKmL > 2, `dio ${rows[2].fuelEfficiencyKmL}`)
  assert.ok(summary.fuelEfficiencyKmL > 2)
})

test("sin consumo no hay eficiencia, ni cero ni inventada", () => {
  const { rows, summary } = buildItineraryResult({
    asset: {},
    points: [punto(0, 100, 0), punto(20, 100, 40000)],
  })

  assert.equal(rows.at(-1).fuelEfficiencyKmL, null)
  assert.equal(summary.fuelEfficiencyKmL, null)
})
