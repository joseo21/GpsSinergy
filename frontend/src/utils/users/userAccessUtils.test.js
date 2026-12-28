import assert from "node:assert/strict"
import test from "node:test"

import { userMatchesSearch } from "./userAccessUtils.js"

// users-3 (28-12-2026): el rol se busca con UNA funcion, `rolPorId`, que
// compara como texto. Antes esta busqueda comparaba con `===`.
test("buscar un usuario por el nombre de su rol, con el id del rol como número o como texto", () => {
  const user = { id: "user-1", name: "Ana", email: "ana@x.cl", status: "active" }
  const roles = [{ id: 3, name: "Supervisor de flota" }]
  for (const role of [3, "3"]) {
    const accesses = [{ userId: "user-1", role, modules: [] }]
    assert.equal(userMatchesSearch({ user, accesses, roles, term: "supervisor" }), true, `con role=${JSON.stringify(role)}`)
  }
  assert.equal(userMatchesSearch({ user, accesses: [{ userId: "user-1", role: 3, modules: [] }], roles, term: "gerente" }), false)
  assert.equal(userMatchesSearch({ user, accesses: [], roles, term: "" }), true)
})
