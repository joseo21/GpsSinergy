import test from "node:test"
import assert from "node:assert/strict"

import { rolesDeLaEmpresa, rolPorDefecto, rolPorId } from "./rolesDeEmpresa.js"

const roles = [
  { id: "1", name: "Administrador", companyId: null },
  { id: "4", name: "Visualizador", companyId: null },
  { id: "9", name: "Bodega Sinergy", companyId: "company-001" },
  { id: "12", name: "Despacho Robin", companyId: "company-003" },
]

test("en una empresa se ofrecen los de fábrica y los suyos, nunca los de otra", () => {
  assert.deepEqual(rolesDeLaEmpresa(roles, "company-003").map((r) => r.id), ["1", "4", "12"])
  assert.deepEqual(rolesDeLaEmpresa(roles, "company-001").map((r) => r.id), ["1", "4", "9"])
})

test("un acceso nuevo nace como Visualizador", () => {
  assert.equal(rolPorDefecto(roles), "4")
  assert.equal(rolPorDefecto([{ id: "1", name: "Administrador" }]), "1")
  assert.equal(rolPorDefecto([{ id: "9", name: "Propio", companyId: "company-001" }]), null)
})

test("un rol por su id, con el id como numero o como texto (28-12-2026)", () => {
  const roles = [{ id: 3, name: "Administrador" }, { id: "role-7", name: "Propio" }]
  assert.equal(rolPorId(roles, "3")?.name, "Administrador")
  assert.equal(rolPorId(roles, 3)?.name, "Administrador")
  assert.equal(rolPorId(roles, "role-7")?.name, "Propio")
  assert.equal(rolPorId(roles, 9), null)
  assert.equal(rolPorId(roles, ""), null)
  assert.equal(rolPorId(null, 3), null)
})
