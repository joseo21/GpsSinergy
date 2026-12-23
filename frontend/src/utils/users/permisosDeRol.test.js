import test from "node:test"
import assert from "node:assert/strict"

import { matrizDelRol, modulosParaGuardar } from "./permisosDeRol.js"

const modules = [{ id: "assets" }, { id: "users" }]
const moduleFunctions = [
  { id: "assets-view", moduleId: "assets", actions: ["view", "export"] },
  { id: "assets-manage", moduleId: "assets", actions: ["view", "edit"] },
  { id: "users-view", moduleId: "users", actions: ["view"] },
]
const operador = { id: "3", functions: [{ functionId: "assets-view", permissions: { view: true, export: true } }, { functionId: "assets-manage", permissions: { edit: true } }] }
const visualizador = { id: "4", functions: [{ functionId: "assets-view", permissions: { view: true } }] }

test("elegir otro rol deja la matriz de ESE rol, no la del anterior", () => {
  const m = matrizDelRol(visualizador, moduleFunctions, modules)
  assert.deepEqual(m.functions, [
    { functionId: "assets-view", enabled: true, permissions: { view: true, export: false } },
    { functionId: "assets-manage", enabled: false, permissions: { view: false, edit: false } },
    { functionId: "users-view", enabled: false, permissions: { view: false } },
  ])
  assert.deepEqual(m.modules, [
    { moduleId: "assets", enabled: true },
    { moduleId: "users", enabled: false },
  ])
  assert.equal(matrizDelRol(operador, moduleFunctions, modules).functions[1].permissions.edit, true)
})

test("un módulo donde el rol no da nada no se manda apagado", () => {
  const { modules: m } = matrizDelRol(visualizador, moduleFunctions, modules)
  assert.deepEqual(modulosParaGuardar(m, visualizador, moduleFunctions), [
    { moduleId: "assets", enabled: true },
    { moduleId: "users", enabled: true },
  ])
})

test("apagar a mano un módulo que el rol sí da sigue siendo un ajuste", () => {
  const m = [{ moduleId: "assets", enabled: false }, { moduleId: "users", enabled: false }]
  assert.deepEqual(modulosParaGuardar(m, operador, moduleFunctions), [
    { moduleId: "assets", enabled: false },
    { moduleId: "users", enabled: true },
  ])
})

test("sin el rol a la vista, se manda lo que dice la matriz", () => {
  assert.deepEqual(modulosParaGuardar([{ moduleId: "users", enabled: false }], null, moduleFunctions), [
    { moduleId: "users", enabled: false },
  ])
})
