import { test } from "node:test"
import { strict as assert } from "node:assert"

import { coincideConAlguno, terminosDeBusqueda } from "./busquedaDeActivos.js"

const flota = [
  { patente: "HWFY29", vehiculo: "HWFY29 - CAN", imei: "861", conductor: "Juan Pérez" },
  { patente: "BYGY90", vehiculo: "BYGY90 - CAN", imei: "862" },
  { patente: "GRHY60", vehiculo: "GRHY60 - 328 - CERRADURA", imei: "863" },
]
const busca = (texto) => flota.filter((a) => coincideConAlguno(a, terminosDeBusqueda(texto))).map((a) => a.patente)

test("dos patentes por espacio, por coma o por punto y coma: las dos", () => {
  assert.deepEqual(busca("HWFY29 BYGY90"), ["HWFY29", "BYGY90"])
  assert.deepEqual(busca("HWFY29, BYGY90"), ["HWFY29", "BYGY90"])
  assert.deepEqual(busca("hwfy29;bygy90"), ["HWFY29", "BYGY90"])
})
test("por IMEI y por conductor, sin tildes", () => {
  assert.deepEqual(busca("863"), ["GRHY60"])
  assert.deepEqual(busca("perez"), ["HWFY29"])
})
test("un guion suelto no trae la flota entera", () => {
  assert.deepEqual(terminosDeBusqueda("HWFY29 - CAN"), ["hwfy29", "can"])
  assert.deepEqual(busca("GRHY60 -"), ["GRHY60"])
})
test("vacio: todos", () => {
  assert.deepEqual(busca(""), ["HWFY29", "BYGY90", "GRHY60"])
  assert.deepEqual(busca("  ,  "), ["HWFY29", "BYGY90", "GRHY60"])
})
