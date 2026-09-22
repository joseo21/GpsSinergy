import assert from "node:assert/strict"
import test from "node:test"

import {
  buildDailyMileageModel,
  buildDayColumns,
  buildPeriodComparison,
  buildPreviousPeriod,
} from "./dailyMileageModel.js"

/* Un punto por dia, corrido `metros` hacia el este. */
const punto = (dia, hora, metros) => ({
  timestamp: `2026-09-${String(dia).padStart(2, "0")}T${String(hora).padStart(2, "0")}:00:00`,
  lat: -33.45,
  lng: -70.66 + metros / 92800,
  speed: 40,
})

test("arma una columna por dia del periodo", () => {
  const dias = buildDayColumns("2026-09-10", "2026-09-14")

  assert.deepEqual(
    dias.map((dia) => dia.label),
    ["10/09", "11/09", "12/09", "13/09", "14/09"],
  )
})

test("un periodo al reves no devuelve columnas", () => {
  assert.deepEqual(buildDayColumns("2026-09-14", "2026-09-10"), [])
  assert.deepEqual(buildDayColumns("", ""), [])
})

test("un periodo larguisimo se corta: mas de 31 columnas no se leen", () => {
  assert.equal(buildDayColumns("2026-01-01", "2026-12-31").length, 31)
})

test("los dias sin movimiento salen en cero, no faltan", () => {
  const historial = {
    1: [punto(10, 8, 0), punto(10, 9, 5000), punto(12, 8, 5000), punto(12, 9, 8000)],
  }
  const modelo = buildDailyMileageModel({
    assets: [{ id: "1", patente: "ABCD12" }],
    getReportsForAsset: (activo) => historial[activo.id],
    dateFrom: "2026-09-10",
    dateTo: "2026-09-12",
  })

  const fila = modelo.rows[0]

  assert.equal(fila.kmPerDay.length, 3)
  assert.ok(fila.kmPerDay[0] > 4 && fila.kmPerDay[0] < 6, `dia 10: ${fila.kmPerDay[0]}`)
  assert.equal(fila.kmPerDay[1], 0)
  assert.ok(fila.kmPerDay[2] > 2 && fila.kmPerDay[2] < 4, `dia 12: ${fila.kmPerDay[2]}`)
})

test("ordena por lo que mas anduvo y calcula la barra contra ese", () => {
  const historial = {
    1: [punto(10, 8, 0), punto(10, 9, 10000)],
    2: [punto(10, 8, 0), punto(10, 9, 5000)],
    3: [],
  }
  const modelo = buildDailyMileageModel({
    assets: [
      { id: "2", patente: "MEDIO" },
      { id: "1", patente: "MAXIMO" },
      { id: "3", patente: "QUIETO" },
    ],
    getReportsForAsset: (activo) => historial[activo.id],
    dateFrom: "2026-09-10",
    dateTo: "2026-09-10",
  })

  // Los quietos no van mezclados en la tabla: tienen su propia seccion.
  assert.deepEqual(
    modelo.rows.map((fila) => fila.label),
    ["MAXIMO", "MEDIO"],
  )
  assert.deepEqual(
    modelo.idleRows.map((fila) => fila.label),
    ["QUIETO"],
  )
  assert.deepEqual(
    modelo.allRows.map((fila) => fila.label),
    ["MAXIMO", "MEDIO", "QUIETO"],
  )
  assert.equal(modelo.rows[0].share, 1)
  assert.ok(modelo.rows[1].share > 0.4 && modelo.rows[1].share < 0.6)
  assert.equal(modelo.idleRows[0].share, 0)
})

test("distingue el que no se movio del que no reporto", () => {
  const modelo = buildDailyMileageModel({
    assets: [
      { id: "1", patente: "REPORTA" },
      { id: "2", patente: "MUDO" },
    ],
    getReportsForAsset: (activo) => (activo.id === "1" ? [punto(10, 8, 0), punto(10, 9, 0)] : []),
    dateFrom: "2026-09-10",
    dateTo: "2026-09-10",
  })

  const reporta = modelo.idleRows.find((fila) => fila.label === "REPORTA")
  const mudo = modelo.idleRows.find((fila) => fila.label === "MUDO")

  assert.equal(reporta.reported, true)
  assert.equal(mudo.reported, false)
  // Los dos hicieron 0 km, pero por razones distintas.
  assert.equal(reporta.totalKm, 0)
  assert.equal(mudo.totalKm, 0)
  // Y se separan tambien en la seccion de atencion: uno lo arregla el
  // taller, el otro lo arregla quien programa los viajes.
  assert.deepEqual(
    modelo.attention.silent.map((fila) => fila.label),
    ["MUDO"],
  )
  assert.deepEqual(
    modelo.attention.parked.map((fila) => fila.label),
    ["REPORTA"],
  )
})

test("los totales describen la flota entera", () => {
  const historial = {
    1: [punto(10, 8, 0), punto(10, 9, 10000)],
    2: [],
  }
  const modelo = buildDailyMileageModel({
    assets: [
      { id: "1", patente: "A" },
      { id: "2", patente: "B" },
    ],
    getReportsForAsset: (activo) => historial[activo.id],
    dateFrom: "2026-09-10",
    dateTo: "2026-09-11",
  })

  assert.equal(modelo.totals.assets, 2)
  assert.equal(modelo.totals.withoutMovement, 1)
  assert.equal(modelo.totals.days, 2)
  assert.ok(modelo.totals.totalKm > 9 && modelo.totals.totalKm < 11)
  assert.equal(
    Math.round(modelo.totals.averageKm * 100) / 100,
    Math.round((modelo.totals.totalKm / 2) * 100) / 100,
  )
})

test("el periodo anterior tiene el mismo largo y termina el dia previo", () => {
  assert.deepEqual(buildPreviousPeriod("2026-09-08", "2026-09-14"), {
    dateFrom: "2026-09-01",
    dateTo: "2026-09-07",
    days: 7,
  })
})

test("sin periodo previo no hay comparacion inventada", () => {
  assert.equal(buildPeriodComparison({ totals: { totalKm: 10 } }, null), null)
})

test("la variacion contra el periodo anterior sale en km y en porcentaje", () => {
  const comparacion = buildPeriodComparison(
    { totals: { totalKm: 120, moved: 5 } },
    { totals: { totalKm: 100, moved: 4 } },
  )

  assert.equal(comparacion.deltaKm, 20)
  assert.equal(comparacion.changePercent, 20)
  assert.equal(comparacion.currentMoved, 5)
})

test("sin base no hay porcentaje: cero kilometros no son cero por ciento", () => {
  const comparacion = buildPeriodComparison({ totals: { totalKm: 80 } }, { totals: { totalKm: 0 } })

  assert.equal(comparacion.changePercent, null)
  assert.equal(comparacion.deltaKm, 80)
})

test("horas en marcha, ralenti y velocidades por vehiculo", () => {
  // Dos puntos a 10 minutos: se mueve en el primer tramo y queda en
  // ralenti en el segundo, con el contacto puesto en los dos.
  const reportes = [
    { timestamp: "2026-09-10T08:00:00", lat: -33.45, lng: -70.66, speed: 60, ignition: true },
    {
      timestamp: "2026-09-10T08:10:00",
      lat: -33.45,
      lng: -70.66 + 10000 / 92800,
      speed: 60,
      ignition: true,
    },
    {
      timestamp: "2026-09-10T08:20:00",
      lat: -33.45,
      lng: -70.66 + 10000 / 92800,
      speed: 0,
      ignition: true,
    },
  ]

  const modelo = buildDailyMileageModel({
    assets: [{ id: "1", vehiculo: "Camión 1" }],
    getReportsForAsset: () => reportes,
    dateFrom: "2026-09-10",
    dateTo: "2026-09-10",
  })

  const fila = modelo.rows[0]

  assert.equal(fila.label, "Camión 1")
  assert.ok(Math.abs(fila.movingMinutes - 10) < 0.01, `marcha: ${fila.movingMinutes}`)
  assert.ok(Math.abs(fila.idleMinutes - 10) < 0.01, `ralenti: ${fila.idleMinutes}`)
  assert.equal(fila.maxSpeed, 60)
  // ~10 km en 10 minutos de marcha: 60 km/h, no 30 (el periodo dura 20).
  assert.ok(fila.averageSpeed > 55 && fila.averageSpeed < 65, `promedio: ${fila.averageSpeed}`)
  assert.equal(fila.reportsIgnition, true)
})

test("el equipo que no manda ignicion no tiene ralenti cero: no tiene dato", () => {
  const reportes = [
    { timestamp: "2026-09-10T08:00:00", lat: -33.45, lng: -70.66, speed: 60 },
    { timestamp: "2026-09-10T08:10:00", lat: -33.45, lng: -70.65, speed: 60 },
  ]

  const modelo = buildDailyMileageModel({
    assets: [{ id: "1", patente: "SINIGN" }],
    getReportsForAsset: () => reportes,
    dateFrom: "2026-09-10",
    dateTo: "2026-09-10",
  })

  assert.equal(modelo.rows[0].reportsIgnition, false)
})

test("el promedio de atencion se calcula solo sobre los que se movieron", () => {
  const largo = [punto(10, 8, 0), punto(10, 9, 30000)]
  const corto = [punto(10, 8, 0), punto(10, 9, 1000)]
  const historial = { 1: largo, 2: corto, 3: corto, 4: [] }

  const modelo = buildDailyMileageModel({
    assets: [
      { id: "1", patente: "LARGO" },
      { id: "2", patente: "CORTO-A" },
      { id: "3", patente: "CORTO-B" },
      { id: "4", patente: "QUIETO" },
    ],
    getReportsForAsset: (activo) => historial[activo.id],
    dateFrom: "2026-09-10",
    dateTo: "2026-09-10",
  })

  // El promedio de los tres activos es ~10,7 km; el quieto no lo baja.
  assert.ok(modelo.attention.averageKm > 10, `promedio: ${modelo.attention.averageKm}`)
  assert.deepEqual(
    modelo.attention.aboveAverage.map((fila) => fila.label),
    ["LARGO"],
  )
  assert.deepEqual(
    modelo.attention.belowAverage.map((fila) => fila.label),
    ["CORTO-A", "CORTO-B"],
  )
})

test("la flota dia por dia suma a todos los vehiculos", () => {
  const historial = {
    1: [punto(10, 8, 0), punto(10, 9, 10000)],
    2: [punto(11, 8, 0), punto(11, 9, 5000)],
  }

  const modelo = buildDailyMileageModel({
    assets: [
      { id: "1", patente: "A" },
      { id: "2", patente: "B" },
    ],
    getReportsForAsset: (activo) => historial[activo.id],
    dateFrom: "2026-09-10",
    dateTo: "2026-09-11",
  })

  assert.equal(modelo.fleetKmPerDay.length, 2)
  assert.ok(modelo.fleetKmPerDay[0].km > 9 && modelo.fleetKmPerDay[0].km < 11)
  assert.ok(modelo.fleetKmPerDay[1].km > 4 && modelo.fleetKmPerDay[1].km < 6)
})

test("un promedio que supera la maxima registrada no es un promedio", () => {
  /*
   * Caso real del equipo 863719061508743: manda posicion pero casi nunca
   * velocidad, asi que acumula kilometros y un minuto de marcha. La
   * division daba 353 km/h para un vehiculo cuya maxima fue 5.
   */
  const reportes = [
    { timestamp: "2026-09-10T08:00:00", lat: -33.45, lng: -70.66, speed: 0 },
    { timestamp: "2026-09-10T08:00:30", lat: -33.45, lng: -70.655, speed: 5 },
    { timestamp: "2026-09-10T20:00:00", lat: -33.45, lng: -70.6, speed: 0 },
  ]

  const modelo = buildDailyMileageModel({
    assets: [{ id: "1", patente: "SINVEL" }],
    getReportsForAsset: () => reportes,
    dateFrom: "2026-09-10",
    dateTo: "2026-09-10",
  })

  assert.equal(modelo.rows[0].averageSpeed, null)
  assert.equal(modelo.rows[0].maxSpeed, 5)
})

test("el consumo del periodo es la diferencia y dice de donde salio", () => {
  const conCombustible = (dia, hora, metros, litros) => ({
    ...punto(dia, hora, metros),
    "io:can_total_fuel_used": litros,
  })

  const modelo = buildDailyMileageModel({
    assets: [
      { id: "1", patente: "CAN01" },
      { id: "2", patente: "SINCAN" },
    ],
    getReportsForAsset: (activo) =>
      activo.id === "1"
        ? [conCombustible(10, 8, 0, 244360), conCombustible(10, 9, 10000, 244410)]
        : [punto(10, 8, 0), punto(10, 9, 10000)],
    dateFrom: "2026-09-10",
    dateTo: "2026-09-10",
  })

  const conCan = modelo.rows.find((fila) => fila.label === "CAN01")
  const sinCan = modelo.rows.find((fila) => fila.label === "SINCAN")

  // 244410 - 244360 = 50, no la suma de las dos lecturas.
  assert.equal(conCan.fuelLiters, 50)
  assert.equal(conCan.fuelSource, "can_total_fuel_used")
  assert.ok(conCan.fuelPer100Km > 400, `rendimiento: ${conCan.fuelPer100Km}`)

  // El que no manda ninguna no consumio cero: no hay dato.
  assert.equal(sinCan.fuelReported, false)
  assert.equal(sinCan.fuelLiters, null)

  // El total de flota no cuenta al mudo como cero.
  assert.equal(modelo.totals.fuelLiters, 50)
  assert.equal(modelo.totals.fuelAssets, 1)
  assert.equal(modelo.totals.fuelSilentAssets, 1)
})
