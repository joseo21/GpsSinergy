import assert from "node:assert/strict"
import test from "node:test"

import {
  PERIODOS_DE_CONSUMO,
  PERIODO_POR_DEFECTO,
  periodoDeConsumo,
} from "./useFleetFuelConsumption.js"
import { buildFuelConsumptionFromTotals } from "../../../utils/reports/fuel/fuelConsumptionModel.js"

test("el periodo por defecto es hoy", () => {
  assert.equal(PERIODO_POR_DEFECTO, "hoy")
  assert.equal(periodoDeConsumo(PERIODO_POR_DEFECTO).dias, 1)
})

test("los tres periodos son hoy, 7 y 30 dias", () => {
  assert.deepEqual(
    PERIODOS_DE_CONSUMO.map((p) => p.dias),
    [1, 7, 30],
  )
})

test("un periodo desconocido cae a hoy, no a undefined", () => {
  assert.equal(periodoDeConsumo("mes-pasado").id, "hoy")
})

test("cada periodo tiene nombre corto para el encabezado de la columna", () => {
  /*
   * "Eficiencia" a secas invita a leer un rendimiento de treinta dias
   * como si fuera el de hoy: es otro dato con el mismo aspecto.
   */
  PERIODOS_DE_CONSUMO.forEach((periodo) => {
    assert.ok(periodo.corto && periodo.corto.length <= 8, `${periodo.id}: ${periodo.corto}`)
  })
})

test("la eleccion de fuente sobre totales usa la misma regla que sobre puntos", () => {
  // La tabla de flota recibe totales ya sumados por la base, no puntos.
  const consumo = buildFuelConsumptionFromTotals(
    {
      can_total_fuel_used: { liters: 158.5, readings: 376, resets: 0 },
      can_fuel_consumed: { liters: 159.9, readings: 376, resets: 0 },
    },
    { km: 542.9, assetType: "truck" },
  )

  assert.equal(consumo.selection, "coinciden")
  assert.equal(consumo.source, "can_fuel_consumed")
  assert.equal(consumo.liters, 159.9)
})

test("sin ninguna de las dos, no hay dato y no hay cero", () => {
  const consumo = buildFuelConsumptionFromTotals(
    { can_total_fuel_used: { liters: null }, can_fuel_consumed: { liters: null } },
    { km: 100 },
  )

  assert.equal(consumo.reported, false)
  assert.equal(consumo.liters, null)
})
