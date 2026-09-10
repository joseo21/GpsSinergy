import assert from "node:assert/strict"
import test from "node:test"

import {
  accessMatrixToRoleFunctions,
  canDeleteRole,
  canEditRole,
  countRolePermissions,
  countRoleUsage,
  getRoleOriginLabel,
  roleToAccessMatrix,
} from "./roleMatrixUtils.js"

const modules = [
  { id: "assets", name: "Activos" },
  { id: "reports", name: "Reportes" },
]

const moduleFunctions = [
  { id: "assets-view", moduleId: "assets", name: "Monitoreo", actions: ["view"] },
  {
    id: "assets-manage",
    moduleId: "assets",
    name: "Gestion",
    actions: ["view", "create", "edit", "delete"],
  },
  {
    id: "reports-execute",
    moduleId: "reports",
    name: "Ejecutar",
    actions: ["view", "execute", "export"],
  },
]

const rol = {
  id: "5",
  name: "Despacho",
  companyId: "company-001",
  functions: [
    { functionId: "assets-view", permissions: { view: true } },
    { functionId: "reports-execute", permissions: { view: true, export: true } },
  ],
}

test("roleToAccessMatrix fills in the functions the role does not mention", () => {
  const matriz = roleToAccessMatrix({ role: rol, modules, moduleFunctions })

  assert.equal(matriz.functions.length, 3)

  const gestion = matriz.functions.find((item) => item.functionId === "assets-manage")
  const ejecutar = matriz.functions.find((item) => item.functionId === "reports-execute")

  assert.equal(gestion.enabled, false)
  assert.deepEqual(Object.keys(gestion.permissions).sort(), ["create", "delete", "edit", "view"])
  assert.equal(ejecutar.permissions.export, true)
  assert.equal(ejecutar.permissions.execute, false)

  // El modulo se prende solo si alguna de sus funciones lo esta.
  assert.deepEqual(matriz.modules, [
    { moduleId: "assets", enabled: true },
    { moduleId: "reports", enabled: true },
  ])
})

test("the matrix survives a round trip back to role functions", () => {
  const matriz = roleToAccessMatrix({ role: rol, modules, moduleFunctions })
  const vuelta = accessMatrixToRoleFunctions(matriz)

  assert.deepEqual(vuelta, [
    { functionId: "assets-view", permissions: { view: true } },
    { functionId: "reports-execute", permissions: { view: true, export: true } },
  ])
})

test("a function with no action left on does not travel", () => {
  const vuelta = accessMatrixToRoleFunctions({
    functions: [
      { functionId: "assets-view", enabled: true, permissions: { view: false } },
      { functionId: "assets-manage", enabled: false, permissions: { view: true } },
      { functionId: "reports-execute", enabled: true, permissions: { view: true } },
    ],
  })

  assert.deepEqual(vuelta, [{ functionId: "reports-execute", permissions: { view: true } }])
})

test("countRolePermissions counts actions, not functions", () => {
  assert.equal(countRolePermissions(rol), 3)
  assert.equal(countRolePermissions({}), 0)
})

test("role usage is counted per access, not per user", () => {
  const conteo = countRoleUsage([
    { id: "a1", userId: "user-001", role: "4" },
    { id: "a2", userId: "user-001", role: "2" },
    { id: "a3", userId: "user-002", role: "4" },
    { id: "a4", userId: "user-003" },
  ])

  assert.equal(conteo.get("4"), 2)
  assert.equal(conteo.get("2"), 1)
  assert.equal(conteo.size, 2)
})

test("what can be done with a role depends on where it comes from", () => {
  const fabrica = { id: "1", system: true }
  const empresa = { id: "5", companyId: "company-001" }
  const global = { id: "9", companyId: null }

  assert.equal(getRoleOriginLabel(fabrica), "De fabrica")
  assert.equal(getRoleOriginLabel(empresa), "De la empresa")
  assert.equal(getRoleOriginLabel(global), "Global")

  // De fabrica: nadie, ni la plataforma. Se duplica y se edita la copia.
  assert.equal(canEditRole({ role: fabrica, isPlatformAdmin: true }), false)
  assert.equal(canEditRole({ role: empresa, isPlatformAdmin: false }), true)
  assert.equal(canEditRole({ role: global, isPlatformAdmin: false }), false)
  assert.equal(canEditRole({ role: global, isPlatformAdmin: true }), true)
})

test("a role that is assigned to someone cannot be deleted", () => {
  const empresa = { id: "5", companyId: "company-001" }

  assert.equal(canDeleteRole({ role: empresa, usageCount: 0 }), true)
  assert.equal(canDeleteRole({ role: empresa, usageCount: 1 }), false)
  assert.equal(canDeleteRole({ role: { id: "1", system: true }, usageCount: 0 }), false)
})
