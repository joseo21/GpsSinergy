import assert from "node:assert/strict"
import test from "node:test"

import { activosSinVariable } from "../../utils/reports/execution/assetReportEventUtils.js"

/**
 * El texto del aviso se arma en el composable, que arrastra medio modulo
 * de Vue. Lo que se prueba aca es la regla que lo hace legible: agrupar
 * las variables por el conjunto de equipos al que le faltan.
 *
 * Sin agrupar, un reporte de CAN -- que necesita tres variables --
 * escupia la misma frase tres veces con la misma lista de patentes.
 */
const agrupar = (faltas) => {
  const porConjunto = new Map()

  faltas.forEach((falta) => {
    const clave = falta.activos
      .map((activo) => String(activo.id))
      .sort()
      .join("|")

    if (!porConjunto.has(clave)) porConjunto.set(clave, { activos: falta.activos, etiquetas: [] })

    porConjunto.get(clave).etiquetas.push(falta.etiqueta)
  })

  return [...porConjunto.values()]
}

const punto = (extra) => ({
  fecha: "2026-09-14T10:00:00.000Z",
  timestamp: "2026-09-14T10:00:00.000Z",
  ...extra,
})

test("tres variables que le faltan al mismo equipo se dicen en una sola frase", () => {
  const mudo = { id: "1", patente: "ABCD12" }
  const historial = [punto({ canDtcCount: 0, canBatteryVoltage: 0, canEngineTemp: 0 })]

  const grupos = agrupar(activosSinVariable("can", [mudo], () => historial))

  assert.equal(grupos.length, 1)
  assert.deepEqual(grupos[0].etiquetas, [
    "códigos de falla",
    "voltaje de batería",
    "temperatura de motor",
  ])
})

test("si a cada equipo le falta algo distinto, no se mezclan", () => {
  const sinFalla = { id: "1", patente: "ABCD12" }
  const sinTemperatura = { id: "2", patente: "EFGH34" }
  const historial = {
    1: [punto({ canDtcCount: 0, canBatteryVoltage: 24, canEngineTemp: 88 })],
    2: [punto({ canDtcCount: 2, canBatteryVoltage: 24, canEngineTemp: 0 })],
  }

  const grupos = agrupar(
    activosSinVariable("can", [sinFalla, sinTemperatura], (activo) => historial[activo.id]),
  )

  assert.equal(grupos.length, 2)
  assert.deepEqual(
    grupos.map((grupo) => [grupo.activos.map((a) => a.patente), grupo.etiquetas]),
    [
      [["ABCD12"], ["códigos de falla"]],
      [["EFGH34"], ["temperatura de motor"]],
    ],
  )
})

test("el equipo que mide todo no aparece en ningun grupo", () => {
  const completo = { id: "1", patente: "ABCD12" }
  const historial = [punto({ canDtcCount: 3, canBatteryVoltage: 24, canEngineTemp: 88 })]

  assert.deepEqual(
    activosSinVariable("can", [completo], () => historial),
    [],
  )
})
