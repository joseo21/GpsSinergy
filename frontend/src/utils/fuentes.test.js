import assert from "node:assert/strict"
import test from "node:test"

import { FUENTES, fuenteValida, pilaDe } from "./fuentes.js"

test("son las cinco pedidas, la del sistema primero y por defecto", () => {
  assert.deepEqual(FUENTES.map((f) => f.id), ["sistema", "inter", "roboto", "open-sans", "lato"])
  assert.equal(fuenteValida("comic-sans"), "sistema")
  assert.equal(fuenteValida(null), "sistema")
  assert.equal(fuenteValida("lato"), "lato")
})

test("toda pila termina en una de respaldo y la del sistema empieza en Segoe UI", () => {
  for (const f of FUENTES) assert.match(f.pila, /sans-serif$/)
  assert.match(pilaDe("sistema"), /^"Segoe UI"/)
  assert.match(pilaDe("inter"), /^"Inter Variable"/)
})
