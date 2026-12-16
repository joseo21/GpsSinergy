import { strict as assert } from "node:assert"
import { test } from "node:test"

import { bandasDeGravedad, cambiosPendientes, validarConsumo, validarLimite } from "./borradorDeLimites.js"

test("los limites validan como la API: 10 a 200, vacio es el de la plataforma", () => {
  assert.equal(validarLimite(""), "")
  assert.equal(validarLimite(null), "")
  assert.equal(validarLimite("90"), "")
  assert.notEqual(validarLimite("9"), "")
  assert.notEqual(validarLimite("201"), "")
  assert.notEqual(validarLimite("abc"), "")
})

test("el consumo valida como la API: mas de 0 y hasta 100, y vacio NO vale", () => {
  assert.equal(validarConsumo("3.49"), "")
  assert.notEqual(validarConsumo("0"), "")
  assert.notEqual(validarConsumo("101"), "")
  // Vacio es «el de la plataforma» (16-12-2026), igual que el limite.
  assert.equal(validarConsumo(""), "")
})

test("volver a escribir lo guardado no es un cambio", () => {
  assert.deepEqual(cambiosPendientes({ truck: "90" }, { truck: 90 }), [])
  assert.deepEqual(cambiosPendientes({ truck: "" }, { truck: null }), [])
})

test("un cambio dice que habia y que queda, y vaciar es volver a la plataforma", () => {
  assert.deepEqual(cambiosPendientes({ truck: "80", bus: "" }, { truck: 90, bus: 100 }), [
    { tipo: "truck", antes: 90, despues: 80 },
    { tipo: "bus", antes: 100, despues: null },
  ])
})

test("las bandas son las del informe de excesos: cierra a -5, moderado desde +10, grave desde +20", () => {
  assert.deepEqual(bandasDeGravedad(90), { limite: 90, cierra: 85, moderado: 100, grave: 110 })
  assert.equal(bandasDeGravedad("x"), null)
})
