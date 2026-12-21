import assert from "node:assert/strict"
import test from "node:test"

import { MENSAJE_COSTO, errorDeCosto, erroresDelFormulario } from "./costoValido.js"

test("acepta los montos como los escribe su pantalla", () => {
  for (const v of ["$ 0", "0", "45000", "$ 45.000", "45.000", "1.234.567", "45.000,5", "$45.000"]) {
    assert.equal(errorDeCosto(v), "", v)
  }
})

test("un negativo, un vacio o algo que no es un numero se marca", () => {
  for (const v of ["-5000", "$ -5.000", "- 1", "", "  ", "abc", "4.5", "45.00"]) {
    assert.equal(errorDeCosto(v), MENSAJE_COSTO, v)
  }
})

test("en los estimados de una OT nueva, vacio esta permitido pero negativo no", () => {
  assert.equal(errorDeCosto("", { obligatorio: false }), "")
  assert.equal(errorDeCosto("-1", { obligatorio: false }), MENSAJE_COSTO)
})

test("los errores salen por campo, segun el formulario", () => {
  assert.deepEqual(erroresDelFormulario("cost", { labor: "-1", parts: "$ 0", other: "" }),
    { labor: MENSAJE_COSTO, other: MENSAJE_COSTO })
  assert.deepEqual(erroresDelFormulario("create-order", { estimatedLabor: "", estimatedParts: "-3" }),
    { estimatedParts: MENSAJE_COSTO })
  assert.deepEqual(erroresDelFormulario("maintenance", { labor: "-1" }), {})
})
