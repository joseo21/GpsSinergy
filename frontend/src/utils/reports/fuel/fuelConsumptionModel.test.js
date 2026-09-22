import assert from "node:assert/strict"
import test from "node:test"

import {
  acumularContador,
  buildFuelConsumption,
  buildFuelEfficiency,
} from "./fuelConsumptionModel.js"

const punto = (minuto, variables) => ({
  timestamp: `2026-09-22T13:${String(minuto).padStart(2, "0")}:00`,
  ...Object.fromEntries(Object.entries(variables).map(([k, v]) => [`io:${k}`, v])),
})

test("el consumo es la diferencia, nunca la suma", () => {
  /*
   * Es el mismo error que dio treinta y un millones de kilometros
   * sumando odometros absolutos. Sumar estas cuatro lecturas daria
   * 976.516 unidades; la respuesta son 6.
   */
  const puntos = [
    punto(0, { can_total_fuel_used: 244160 }),
    punto(1, { can_total_fuel_used: 244162 }),
    punto(2, { can_total_fuel_used: 244164 }),
    punto(3, { can_total_fuel_used: 244166 }),
  ]

  assert.equal(buildFuelConsumption(puntos).liters, 6)
})

test("gana el contador del vehiculo cuando estan los dos", () => {
  const puntos = [
    punto(0, { can_total_fuel_used: 1000, can_fuel_consumed: 50 }),
    punto(1, { can_total_fuel_used: 1030, can_fuel_consumed: 80 }),
  ]

  const consumo = buildFuelConsumption(puntos)

  assert.equal(consumo.source, "can_total_fuel_used")
  // 30 y no 60: una sola fuente por vehiculo y periodo.
  assert.equal(consumo.liters, 30)
})

test("sin el del vehiculo, cae al del adaptador", () => {
  const puntos = [punto(0, { can_fuel_consumed: 50 }), punto(1, { can_fuel_consumed: 95 })]
  const consumo = buildFuelConsumption(puntos)

  assert.equal(consumo.source, "can_fuel_consumed")
  assert.equal(consumo.liters, 45)
})

test("el equipo que no manda ninguna no consumio cero: no hay dato", () => {
  const consumo = buildFuelConsumption([punto(0, { can_engine_rpm: 900 })])

  assert.equal(consumo.reported, false)
  assert.equal(consumo.liters, null)
})

test("un contador que baja es un reinicio, no consumo negativo", () => {
  // 120 -> 128 (8), reinicio, 0 -> 15 (15). Total 23, nunca -113.
  const { total, resets } = acumularContador([120, 128, 0, 6, 15])

  assert.equal(total, 23)
  assert.equal(resets, 1)
})

test("varios reinicios seguidos se cuentan todos", () => {
  const { total, resets } = acumularContador([10, 14, 2, 5, 1, 4])

  // (14-10) + 2 + (5-2) + 1 + (4-1) = 4 + 2 + 3 + 1 + 3 = 13
  assert.equal(total, 13)
  assert.equal(resets, 2)
})

test("una sola lectura no permite medir un periodo", () => {
  const consumo = buildFuelConsumption([punto(0, { can_total_fuel_used: 500 })])

  assert.equal(consumo.reported, true)
  assert.equal(consumo.measurable, false)
  assert.equal(consumo.liters, 0)
})

test("las lecturas se ordenan por fecha antes de restar", () => {
  // Si llegan desordenadas, restar en orden de llegada inventa reinicios.
  const puntos = [
    punto(5, { can_total_fuel_used: 150 }),
    punto(0, { can_total_fuel_used: 100 }),
    punto(2, { can_total_fuel_used: 120 }),
  ]

  const consumo = buildFuelConsumption(puntos)

  assert.equal(consumo.liters, 50)
  assert.equal(consumo.resets, 0)
})

test("un cero es una lectura; ausente no", () => {
  const consumo = buildFuelConsumption([
    punto(0, { can_total_fuel_used: 0 }),
    punto(1, { can_total_fuel_used: 4 }),
  ])

  assert.equal(consumo.reported, true)
  assert.equal(consumo.liters, 4)
})

test("el rendimiento necesita los dos numeros", () => {
  assert.equal(buildFuelEfficiency(49, 156.1).toFixed(1), "31.4")
  assert.equal(buildFuelEfficiency(49, 0), null)
  assert.equal(buildFuelEfficiency(null, 100), null)
})
