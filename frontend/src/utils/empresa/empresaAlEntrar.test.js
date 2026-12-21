import assert from "node:assert/strict"
import { test } from "node:test"

import { empresaAlEntrar } from "./empresaAlEntrar.js"

const FLOTA = [{ moduleId: "assets", enabled: true }]
const ACCESOS = [
  { companyId: "company-001", companyName: "Sinergy Interno", modules: [] },
  { companyId: "company-002", companyName: "Transportes San Pedro", modules: FLOTA },
  { companyId: "company-003", companyName: "Forestal Los Robles", modules: FLOTA },
]

test("la última empresa, si todavía tiene acceso", () => {
  assert.deepEqual(empresaAlEntrar({ ultima: "company-003", accesos: ACCESOS }), { companyId: "company-003", aviso: "" })
})

test("sin última, o sin acceso a ella: la primera con Flota", () => {
  assert.equal(empresaAlEntrar({ accesos: ACCESOS }).companyId, "company-002")
  assert.equal(empresaAlEntrar({ ultima: "company-099", accesos: ACCESOS }).companyId, "company-002")
  assert.equal(empresaAlEntrar({ accesos: [ACCESOS[0]] }).companyId, "company-001", "si ninguna tiene Flota, la primera")
})

test("la última suspendida: otra, con el aviso que la nombra", () => {
  const r = empresaAlEntrar({ ultima: "company-004", accesos: ACCESOS,
    suspendidas: [{ companyId: "company-004", nombre: "Nvidia" }] })
  assert.equal(r.companyId, "company-002")
  assert.equal(r.aviso, "La empresa «Nvidia» está suspendida. Te llevamos a «Transportes San Pedro».")
})

test("sin accesos no hay empresa", () => {
  assert.deepEqual(empresaAlEntrar({ ultima: "company-001", accesos: [] }), { companyId: "", aviso: "" })
})
