import assert from "node:assert/strict"
import { test } from "node:test"

import { puedeVerUsuarios } from "./apiUsersAdapter.js"

const acceso = (permiso, extra = {}) => ({ status: "active", functions: [{ functionId: "users-view", enabled: true, permissions: { view: permiso } }], ...extra })

test("solo quien puede ver usuarios los pide (30-12-2026)", () => {
  assert.equal(puedeVerUsuarios(null), false)
  assert.equal(puedeVerUsuarios({ isPlatformAdmin: true, accesses: [] }), true)
  assert.equal(puedeVerUsuarios({ accesses: [acceso(true)] }), true)
  assert.equal(puedeVerUsuarios({ accesses: [acceso(false)] }), false)
  assert.equal(puedeVerUsuarios({ accesses: [acceso(true, { status: "inactive" })] }), false)
  assert.equal(puedeVerUsuarios({ accesses: [{ status: "active", functions: [] }] }), false)
})
