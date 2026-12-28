import assert from "node:assert/strict"
import test from "node:test"

import { COMUNAS_POR_REGION, comunasDe } from "./comunas.js"
import { REGIONES } from "./regiones.js"

test("las 16 regiones de la API, y las 346 comunas", () => {
  assert.deepEqual(Object.keys(COMUNAS_POR_REGION).sort(), [...REGIONES].sort())
  assert.equal(Object.values(COMUNAS_POR_REGION).flat().length, 346)
  assert.equal(comunasDe("Metropolitana de Santiago").length, 52)
  assert.ok(comunasDe("La Araucanía").includes("Temuco"))
  assert.deepEqual(comunasDe("No existe"), [])
})
