import { test } from "node:test"
import assert from "node:assert/strict"

import { empresaElegidaDe, mismaPantallaEnOtraEmpresa, recordarEmpresa } from "./empresaElegida.js"

test("la direccion manda; sin empresa en la direccion, la ultima elegida", () => {
  recordarEmpresa("company-002")
  assert.equal(empresaElegidaDe({ params: { empresaId: "company-035" } }), "company-035")
  assert.equal(empresaElegidaDe({ params: {} }), "company-002")
})

test("cambiar de empresa conserva el modulo y no duplica el prefijo", () => {
  assert.equal(mismaPantallaEnOtraEmpresa("/app/company-001/configuracion/limites", "company-035"), "/app/company-035/configuracion/limites")
  assert.equal(mismaPantallaEnOtraEmpresa("/app/company-001", "company-035"), "/app/company-035/activos")
  assert.equal(mismaPantallaEnOtraEmpresa("/empresas", "company-035"), "")
  assert.ok(!/company-company/.test(mismaPantallaEnOtraEmpresa("/app/company-001/alertas", "company-035")))
})
