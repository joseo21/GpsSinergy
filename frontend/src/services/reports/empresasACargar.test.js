import assert from "node:assert/strict"
import test from "node:test"

import { empresasACargar } from "./empresasACargar.js"

const accesos = [{ companyId: "company-001" }, { companyId: "company-002" }, { companyId: "company-035" }, { companyId: "company-001" }]
const en = (ruta, fn) => {
  const antes = globalThis.window
  globalThis.window = { location: { pathname: ruta } }
  try { return fn() } finally { if (antes === undefined) delete globalThis.window; else globalThis.window = antes }
}

test("en una pagina de empresa se pide SOLO esa empresa", () => {
  assert.deepEqual(en("/app/company-002/activos", () => empresasACargar(accesos)), ["company-002"])
})

test("fuera de una pagina de empresa, o en una que no es de la cuenta, se piden todas", () => {
  assert.deepEqual(en("/login", () => empresasACargar(accesos)), ["company-001", "company-002", "company-035"])
  assert.deepEqual(en("/app/company-999/activos", () => empresasACargar(accesos)), ["company-001", "company-002", "company-035"])
})
