import assert from "node:assert/strict"
import test from "node:test"

import { colorValido, pintarCarroceria, tonoDominante } from "./colorDeCarroceria.js"

// Un «dibujo» de 4 pixeles: carroceria azul clara y oscura, un vidrio gris y uno transparente.
const DIBUJO = new Uint8ClampedArray([
  37, 99, 235, 255,   // carroceria azul
  20, 50, 140, 255,   // carroceria azul en sombra
  120, 125, 130, 255, // vidrio gris
  0, 0, 255, 0,       // transparente
])

test("la carroceria es el tono dominante entre lo saturado", () => {
  const t = tonoDominante(DIBUJO)
  assert.ok(t > 200 && t < 240, String(t))
})

test("pintar de rojo cambia solo la carroceria, conserva la sombra y no toca el resto", () => {
  const r = pintarCarroceria(DIBUJO, "#dc2626")
  assert.ok(r[0] > r[2] && r[0] > 150, `rojo: ${r.slice(0, 3)}`)
  assert.ok(r[4] > r[6], `la sombra también roja: ${r.slice(4, 7)}`)
  assert.ok(r[4] < r[0], "y sigue más oscura que la luz")
  assert.deepEqual([...r.slice(8, 16)], [...DIBUJO.slice(8, 16)], "el vidrio y lo transparente no cambian")
  assert.deepEqual([...DIBUJO.slice(0, 4)], [37, 99, 235, 255], "el original queda igual")
})

test("un color inválido deja el dibujo igual", () => {
  assert.deepEqual([...pintarCarroceria(DIBUJO, "rojo")], [...DIBUJO])
  assert.equal(colorValido("#ff6600"), true)
  assert.equal(colorValido("ff660"), false)
})
