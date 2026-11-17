import { strict as assert } from "node:assert"
import { test } from "node:test"

import { digitoVerificador, errorDeRut, formatearRut, limpiarRut, rutValido } from "./rut.js"

test("el digito verificador sale por modulo 11, con la K y el 0", () => {
  assert.equal(digitoVerificador("76000000"), "0")
  assert.equal(digitoVerificador("76145982"), "1")
  assert.equal(digitoVerificador("11111111"), "1")
  // Un cuerpo cuyo resto da 10 lleva K.
  assert.equal(digitoVerificador("10000013"), "K")
})

test("se acepta escrito de cualquier forma y se guarda en una", () => {
  for (const escrito of ["76.000.000-0", "76000000-0", "760000000", " 76 000 000 0 "]) {
    assert.ok(rutValido(escrito), escrito)
    assert.equal(formatearRut(escrito), "76.000.000-0")
  }
  assert.equal(formatearRut("10000013-k"), "10.000.013-K")
  assert.equal(limpiarRut("10.000.013-k"), "10000013K")
})

test("un digito equivocado no pasa, y no se le da apariencia de bueno", () => {
  assert.equal(rutValido("76.000.000-1"), false)
  assert.equal(formatearRut("76000000-1"), "76000000-1")
  assert.match(errorDeRut("76.000.000-1"), /dígito verificador/)
})

test("la K solo al final, y ni vacio ni largo de mas es un RUT", () => {
  assert.equal(rutValido("7K000000-0"), false)
  assert.equal(rutValido(""), false)
  assert.equal(rutValido("123456789-0"), false)
})

test("vacio no es un error: el RUT es opcional en la API", () => {
  assert.equal(errorDeRut(""), "")
  assert.equal(errorDeRut("   "), "")
  assert.equal(errorDeRut("76.145.982-1"), "")
})
