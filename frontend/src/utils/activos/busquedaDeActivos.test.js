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
test("sin importar guiones, mayusculas ni tildes (16-12-2026)", () => {
  assert.deepEqual(busca("HW-FY29"), ["HWFY29"])
  assert.deepEqual(busca("hwfy29"), ["HWFY29"])
  assert.deepEqual(busca("fy29"), ["HWFY29"])
  assert.deepEqual(busca("PÉREZ"), ["HWFY29"])
  assert.deepEqual(busca("cerradura"), ["GRHY60"])
})
test("los campos no se pegan entre si al quitar los guiones", () => {
  // «CAN» del nombre y «862» del IMEI del segundo no forman «can862».
  assert.deepEqual(busca("can862"), [])
})
test("sobre un texto ya armado, la misma regla", async () => {
  const { coincideTextoConAlguno, textoDeBusqueda } = await import("./busquedaDeActivos.js")
  const texto = textoDeBusqueda(flota[0])
  assert.equal(coincideTextoConAlguno(texto, terminosDeBusqueda("hw-fy29")), true)
  assert.equal(coincideTextoConAlguno(texto, terminosDeBusqueda("BYGY90")), false)
  assert.equal(coincideTextoConAlguno(texto, []), true)
})

test("etiquetas: la frase completa primero; si no coincide nada, por términos", async () => {
  const { filtrarPorFrase, textoDeBusqueda } = await import("./busquedaDeActivos.js")
  const flota = [
    { vehiculo: "BYGY90 - CAN", patente: "BYGY90" },
    { vehiculo: "HWFY29 - CAN", patente: "HWFY29" },
    { vehiculo: "PDSC14 - CAN", patente: "PDSC14" },
    { vehiculo: "Rampla 12", patente: "BYGY91" },
  ]
  const nombres = (texto) => filtrarPorFrase(flota, texto, textoDeBusqueda).map((a) => a.vehiculo)
  assert.deepEqual(nombres("BYGY90 - CAN"), ["BYGY90 - CAN"], "el reportado: solo el que coincide entero")
  assert.deepEqual(nombres("bygy90 can"), ["BYGY90 - CAN"])
  assert.deepEqual(nombres("HWFY29 PDSC14"), ["HWFY29 - CAN", "PDSC14 - CAN"], "varias patentes pegadas siguen andando")
  assert.deepEqual(nombres("CAN"), ["BYGY90 - CAN", "HWFY29 - CAN", "PDSC14 - CAN"])
  assert.equal(nombres("").length, 4)
})
