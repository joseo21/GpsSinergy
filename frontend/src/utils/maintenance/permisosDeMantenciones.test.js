import assert from "node:assert/strict"
import test from "node:test"

import { permisosDeMantenciones } from "./permisosDeMantenciones.js"

const conceder = (dadas) => (f, _e, a) => dadas.includes(`${f}:${a}`)

test("sus funciones se preguntan como `maintenance-manage`", () => {
  const p = permisosDeMantenciones(conceder(["maintenance-manage:edit"]), { escriturasConectadas: true })
  assert.equal(p("maintenance-plans", "company-001", "edit"), true)
  assert.equal(p("maintenance-orders", "company-001", "edit"), true)
  assert.equal(p("maintenance-orders", "company-001", "delete"), false)
})

test("mientras las escrituras no esten conectadas, nadie edita: ni la plataforma", () => {
  const todo = () => true
  const p = permisosDeMantenciones(todo)
  assert.equal(p("maintenance-plans", "company-001", "edit"), false)
  assert.equal(p("maintenance-view", "company-001", "view"), true)
})
