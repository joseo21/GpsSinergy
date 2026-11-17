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

/*
 * LAS PARADAS LAS DICE EL SERVIDOR (30-10-2026): el itinerario ya no las
 * cuenta. Lo que se prueba aca es que use lo que llega de `/api/viajes`
 * --y nada mas-- y que sin respuesta NO invente una cuenta propia. La
 * definicion se prueba donde vive: `api/test_viajes.py`.
 */
const VIAJES = {
  tramos: [
    { tipo: "viaje", equipoId: "1", inicio: "2026-09-22T15:00:00Z", fin: "2026-09-22T15:01:00Z",
      duracionS: 60, kmGps: 1.6 },
    { tipo: "detencion", equipoId: "1", inicio: "2026-09-22T15:01:00Z", fin: "2026-09-22T15:20:00Z",
      duracionS: 1140, posicion: { inicio: { lat: -39.846, lng: -72.79 } }, motorS: 300,
      sinReportarS: 0, deducida: false },
    { tipo: "detencion", equipoId: "1", inicio: "2026-09-22T16:00:00Z", fin: "2026-09-22T16:40:00Z",
      duracionS: 2400, posicion: { inicio: { lat: -39.846, lng: -72.79 } }, sinReportarS: 2400,
      deducida: true },
  ],
  resumen: [{ equipoId: "1", fecha: "2026-09-22", segundosEnMarcha: 600, segundosDetenido: 3540 }],
  minDetencionS: 600,
}

test("las paradas son las del servidor, con la deducida marcada", () => {
  const puntos = [punto(0, 100, 0), punto(1, 0, 1600), punto(2, 100, 3200)]
  const { summary } = buildItineraryResult({ asset: {}, points: puntos, viajes: VIAJES })

  assert.equal(summary.stopsCount, 2)
  assert.equal(summary.stops[0].minutes, 19)
  assert.equal(summary.stops[1].texto, "Detenido · equipo sin reportar 40 min")
  assert.equal(summary.movingLabel, "10 min")
  assert.equal(summary.stoppedLabel, "59 min")
  assert.equal(summary.tramos.length, 3)
  assert.equal(summary.viajesDisponibles, true)
})

test("sin respuesta del servidor no se inventan paradas", () => {
  const puntos = [punto(0, 100, 0), ...Array.from({ length: 13 }, (_, i) => punto(1 + i, 0, 1600))]
  const { summary } = buildItineraryResult({ asset: {}, points: puntos, viajes: null })

  assert.equal(summary.stopsCount, 0)
  assert.equal(summary.viajesDisponibles, false)
  assert.equal(summary.movingLabel, "—")
})

test("el umbral lo dice el servidor", () => {
  assert.equal(buildItineraryResult({ asset: {}, points: [], viajes: VIAJES }).summary.stopsMinMinutes, 10)
})

test("una fila por debajo de 3 km/h se marca detenida", () => {
  const { rows } = buildItineraryResult({ asset: {}, points: [punto(0, 2, 0), punto(1, 3, 10)] })
  assert.deepEqual(rows.map((f) => f.status), ["stopped", "moving"])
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

test("el kilometraje sale del CAN cuando el equipo lo manda", () => {
  /*
   * Una sola columna para todos; lo que cambia es de donde sale el
   * numero. El CAN mide las ruedas; el GPS pierde recorrido en cada curva
   * que queda entre dos reportes.
   */
  const conCan = (minuto, metrosGps, metrosCan) => ({
    ...punto(minuto, 90, metrosGps),
    "io:can_total_mileage": metrosCan,
  })

  const { rows, summary } = buildItineraryResult({
    asset: {},
    points: [conCan(0, 0, 500000), conCan(30, 40000, 542000)],
  })

  // 42 km del odometro, no los 40 que da la linea recta entre puntos.
  assert.equal(summary.distanceKm, 42)
  assert.equal(summary.distanceSource, "can")
  assert.equal(rows[0].accumulatedDistanceKm, 0)
  assert.equal(rows[1].accumulatedDistanceKm, 42)
  // La distancia GPS se conserva para poder contrastar.
  assert.ok(summary.gpsDistanceKm > 39 && summary.gpsDistanceKm < 41)
})

test("sin CAN, el kilometraje sigue saliendo de las coordenadas", () => {
  const { summary } = buildItineraryResult({
    asset: {},
    points: [punto(0, 90, 0), punto(30, 90, 40000)],
  })

  assert.equal(summary.distanceSource, "gps")
  assert.ok(summary.distanceKm > 39 && summary.distanceKm < 41)
})

test("un reinicio del odometro CAN no borra el recorrido", () => {
  const conCan = (minuto, metrosCan) => ({
    ...punto(minuto, 90, minuto * 1000),
    "io:can_total_mileage": metrosCan,
  })

  const { summary } = buildItineraryResult({
    asset: {},
    points: [conCan(0, 500000), conCan(10, 510000), conCan(20, 0), conCan(30, 5000)],
  })

  // 10 km antes del reinicio + 5 km despues: 15, nunca -495.
  assert.equal(summary.distanceKm, 15)
})
