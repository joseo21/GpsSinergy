import { test } from "node:test"
import assert from "node:assert/strict"
import { getCellValue } from "./fleetTelemetryColumns.js"

const columna = { key: "velocidad" }

test("un vehiculo offline no muestra su ultima velocidad como si anduviera", () => {
  // BPSZ52 SIMPLE: offline desde el 09-10 y la tabla decia «58 km/h».
  assert.equal(getCellValue({ estado: "offline", velocidad: 58 }, columna), "—")
})

test("un vehiculo en linea muestra su velocidad", () => {
  assert.equal(getCellValue({ estado: "moving", velocidad: 58 }, columna), "58 km/h")
})
