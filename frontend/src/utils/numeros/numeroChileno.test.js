import assert from "node:assert/strict"
import test from "node:test"

import { conUnidad, formatearNumero, leerNumero, motivoDeNumero, redondear } from "./numeroChileno.js"

test("se escribe con o sin puntos de miles, y la coma es el decimal", () => {
  for (const [texto, n] of [["78.540", 78540], ["78540", 78540], ["1.234,5", 1234.5], ["1234,5", 1234.5],
    ["  78 540 ", 78540], ["0", 0], ["0,25", 0.25], [",5", 0.5], ["-3,5", -3.5], ["1.000.000", 1000000], [78540, 78540]]) {
    assert.equal(leerNumero(texto), n, texto)
  }
})

test("UN PUNTO NUNCA ES DECIMAL: «78.54» no es 78,54, y se dice por que", () => {
  for (const t of ["78.54", "1.5", "12.3456", "1,2,3", "abc", "12a", "1..000", ".", "-"]) assert.equal(leerNumero(t), null, t)
  assert.match(motivoDeNumero("78.54"), /coma para los decimales/)
  assert.match(motivoDeNumero("abc"), /solo numeros/)
  assert.equal(motivoDeNumero(""), "")
  assert.equal(motivoDeNumero("78.540"), "")
})

test("se muestra en formato chileno y SIN restos de punto flotante", () => {
  assert.equal(formatearNumero(78540), "78.540")
  assert.equal(formatearNumero(78.5399999999361, { decimales: 2 }), "78,54")
  assert.equal(formatearNumero(78644.1 + 10000, { decimales: 1 }), "88.644,1")
  assert.equal(formatearNumero(0.1 + 0.2, { decimales: 2 }), "0,3")
  assert.equal(formatearNumero(1234.5, { decimales: 1 }), "1.234,5")
  assert.equal(formatearNumero(78540, { decimales: 1 }), "78.540", "sin decimales cuando no hacen falta")
  assert.equal(formatearNumero(""), "")
  assert.equal(conUnidad(78644.1, "km", { decimales: 1 }), "78.644,1 km")
  assert.equal(redondear(78.5399999999361, 2), 78.54)
})
