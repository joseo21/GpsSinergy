import test from "node:test"
import assert from "node:assert/strict"

import { avisosDeFicha, fechaDeAlta, normalizarPatente, primerFaltante } from "./fichaDelActivo.js"

const flota = [
  { id: "asset-1", vehiculo: "Camión 1", patente: "ABCD12", companyId: "company-001" },
  { id: "asset-2", vehiculo: "Camion  2", patente: "", companyId: "company-001" },
  { id: "asset-9", vehiculo: "Camión 1", patente: "ZZZZ99", companyId: "company-002" },
]

test("la patente se escribe como la guarda la API", () => {
  assert.equal(normalizarPatente("  abcd 12 "), "ABCD 12")
  assert.equal(normalizarPatente(null), "")
})

test("nombre repetido avisa (sin tildes ni mayusculas), en la misma empresa y sin contarse a si mismo", () => {
  assert.equal(avisosDeFicha({ nombre: "camion 1", id: "asset-5", empresa: "company-001", activos: flota }).nombreRepetido, "Camión 1")
  assert.equal(avisosDeFicha({ nombre: "Camión 1", id: "asset-1", empresa: "company-001", activos: flota }).nombreRepetido, "")
  assert.equal(avisosDeFicha({ nombre: "Camión 2", empresa: "company-001", activos: flota }).nombreRepetido, "Camion  2")
})

test("patente repetida solo dentro de la empresa", () => {
  assert.equal(avisosDeFicha({ patente: "abcd12", empresa: "company-001", activos: flota }).patenteRepetida, "Camión 1")
  assert.equal(avisosDeFicha({ patente: "ZZZZ99", empresa: "company-001", activos: flota }).patenteRepetida, "")
  assert.equal(avisosDeFicha({ patente: "", empresa: "company-001", activos: flota }).patenteRepetida, "")
})

test("lo que falta para guardar dice a que paso ir", () => {
  assert.deepEqual(primerFaltante({ displayName: " ", imei: "1" }).paso, 0)
  assert.deepEqual(primerFaltante({ displayName: "x", imei: "" }).paso, 2)
  assert.equal(primerFaltante({ displayName: "x", imei: "865" }), null)
  assert.equal(primerFaltante({ displayName: "x", imei: "865" }, { pideModelo: true }).campo, "trackerModel")
})

test("la fecha de alta en dd-mm-aaaa", () => {
  assert.equal(fechaDeAlta("2026-09-04"), "04-09-2026")
  assert.equal(fechaDeAlta("-"), "—")
})
