import assert from "node:assert/strict"
import test from "node:test"

import { claveCompartida, redondearComoElServidor } from "./sharedGeocodeCache.js"

test("la clave redondea un ,5 exacto al par, como round() de Python en la API", () => {
  // El caso real del 23-11-2026: -70,71515 daba -707151 aca y -707152 alla.
  assert.equal(claveCompartida(-33.3675833, -70.71515), "-333676,-707152")
  assert.equal(redondearComoElServidor(2.5), 2)
  assert.equal(redondearComoElServidor(3.5), 4)
  assert.equal(redondearComoElServidor(-2.5), -2)
  assert.equal(redondearComoElServidor(-707151.5), -707152)
  assert.equal(redondearComoElServidor(1.4999), 1)
  assert.equal(redondearComoElServidor(-1.6), -2)
})
