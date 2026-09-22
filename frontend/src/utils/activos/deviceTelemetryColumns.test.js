import assert from "node:assert/strict"
import test from "node:test"

import { DEVICE_TELEMETRY_COLUMNS } from "./deviceTelemetryColumns.js"
import { FLEET_TELEMETRY_COLUMNS } from "./fleetTelemetryColumns.js"
import { itineraryTableColumns } from "./itineraryTableColumns.js"

test("las columnas del equipo son el MISMO objeto en las dos tablas", () => {
  /*
   * Estaban escritas dos veces y ya se habian separado: `canFuelUsed`
   * decia "Comb. usado" en Activos y "Comb. período" en Itinerarios,
   * `lat` era "Lat." aca y "Latitud" alla. Comparar por igualdad de
   * objeto y no de contenido es lo que impide que vuelvan a separarse:
   * si alguien copia la definicion en vez de importarla, esto falla.
   */
  DEVICE_TELEMETRY_COLUMNS.forEach((compartida) => {
    const enActivos = FLEET_TELEMETRY_COLUMNS.find((c) => c.key === compartida.key)
    const enItinerarios = itineraryTableColumns.find((c) => c.key === compartida.key)

    assert.equal(enActivos, compartida, `Activos redefine ${compartida.key}`)
    assert.equal(enItinerarios, compartida, `Itinerarios redefine ${compartida.key}`)
  })
})

test("ninguna tabla repite una clave", () => {
  for (const [nombre, columnas] of [
    ["Activos", FLEET_TELEMETRY_COLUMNS],
    ["Itinerarios", itineraryTableColumns],
  ]) {
    const claves = columnas.map((c) => c.key)

    assert.equal(new Set(claves).size, claves.length, `${nombre} tiene claves repetidas`)
  }
})

test("toda columna condicional dice de que depende", () => {
  // Una condicion vacia esconderia la columna para siempre.
  DEVICE_TELEMETRY_COLUMNS.filter((c) => c.requiresVariable || c.requiresField).forEach((c) => {
    const condicion = c.requiresVariable || c.requiresField

    assert.ok(condicion.length > 0, `${c.key} tiene condicion vacia`)
    assert.ok(
      condicion.split("|").every((nombre) => nombre.trim().length > 0),
      `${c.key} tiene una alternativa vacia: ${condicion}`,
    )
  })
})
