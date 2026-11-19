import assert from "node:assert/strict"
import test from "node:test"

import { buildReportsViewRows, filterReportsViewRows } from "./reportsViewUtils.js"

const T = (id, name, extra = {}) => ({ id, name, reportTypeId: id, category: "operacion", status: "active", isDefault: true, ...extra })
const filas = () => buildReportsViewRows({
  reportTemplates: [T("b", "Beta"), T("a", "Alfa"), T("c", "Carga", { isDefault: false })],
  categoryLabelById: new Map([["operacion", "Operación"]]),
})
const nombres = (rows) => rows.map((r) => r.name)

test("alfabético por defecto, y al revés", () => {
  assert.deepEqual(nombres(filterReportsViewRows({ reportRows: filas() })), ["Alfa", "Beta", "Carga"])
  assert.deepEqual(nombres(filterReportsViewRows({ reportRows: filas(), selectedSort: "alphabetical-desc" })), ["Carga", "Beta", "Alfa"])
})

test("«perfil»: los de menor prioridad primero, y después por nombre", () => {
  const prioridad = (t) => ({ c: 0, b: 1 })[t.reportTypeId] ?? 99
  assert.deepEqual(nombres(filterReportsViewRows({ reportRows: filas(), selectedSort: "perfil", prioridad })), ["Carga", "Beta", "Alfa"])
})

test("«perfil» sin prioridad ordena por nombre", () => {
  assert.deepEqual(nombres(filterReportsViewRows({ reportRows: filas(), selectedSort: "perfil" })), ["Alfa", "Beta", "Carga"])
})

test("Creados y Base filtran", () => {
  assert.deepEqual(nombres(filterReportsViewRows({ reportRows: filas(), selectedReportType: "custom" })), ["Carga"])
  assert.deepEqual(nombres(filterReportsViewRows({ reportRows: filas(), selectedReportType: "default" })), ["Alfa", "Beta"])
})
