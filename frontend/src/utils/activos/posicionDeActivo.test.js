import { strict as assert } from "node:assert"
import { test } from "node:test"

import { posicionDeActivo } from "./posicionDeActivo.js"

test("un activo sin posicion NO cae en el 0,0", () => {
  assert.equal(posicionDeActivo({ lat: null, lng: null }), null)
  assert.equal(posicionDeActivo({ lat: undefined, lng: -73 }), null)
  assert.equal(posicionDeActivo({ lat: "", lng: "" }), null)
  assert.equal(posicionDeActivo({ lat: "  ", lng: -73 }), null)
  assert.equal(posicionDeActivo({}), null)
  assert.equal(posicionDeActivo(null), null)
})

test("una posicion de verdad pasa, tambien como texto", () => {
  assert.deepEqual(posicionDeActivo({ lat: -38.7, lng: -72.6 }), [-38.7, -72.6])
  assert.deepEqual(posicionDeActivo({ lat: "-38.7", lng: "-72.6" }), [-38.7, -72.6])
})

test("un cero EXPLICITO es un numero, no un vacio", () => {
  assert.deepEqual(posicionDeActivo({ lat: 0, lng: 0 }), [0, 0])
})

test("lo que no es numero no se dibuja", () => {
  assert.equal(posicionDeActivo({ lat: "abc", lng: -72 }), null)
  assert.equal(posicionDeActivo({ lat: NaN, lng: -72 }), null)
})
