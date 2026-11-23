import assert from "node:assert/strict"
import test from "node:test"

import { CIERRE_CONECTADO, permisosDeMantenciones } from "./permisosDeMantenciones.js"

const conceder = (dadas) => (f, _e, a) => dadas.includes(`${f}:${a}`)
const TODO = ["maintenance-manage:create", "maintenance-manage:edit", "maintenance-manage:delete", "maintenance-view:view"]

test("sus funciones se preguntan como `maintenance-manage`, y su «editar» pide crear, editar y borrar", () => {
  const p = permisosDeMantenciones(conceder(TODO), { conectadas: new Set(["maintenance-plans", "maintenance-orders"]) })
  assert.equal(p("maintenance-plans", "company-001", "edit"), true)
  assert.equal(p("maintenance-orders", "company-001", "edit"), true)
  const soloEdita = permisosDeMantenciones(conceder(["maintenance-manage:edit"]), { conectadas: new Set(["maintenance-plans"]) })
  assert.equal(soloEdita("maintenance-plans", "company-001", "edit"), false, "sin crear ni borrar, la API rechazaria la mitad")
})

test("etapa 4: tipos, planes y ordenes conectados; el cierre todavia no", () => {
  const p = permisosDeMantenciones(() => true)
  assert.equal(p("maintenance-plans", "company-001", "edit"), true)
  assert.equal(p("maintenance-orders", "company-001", "edit"), true)
  assert.equal(CIERRE_CONECTADO, false, "cerrar y costos son la etapa 5")
  assert.equal(p("maintenance-view", "company-001", "view"), true)
})
