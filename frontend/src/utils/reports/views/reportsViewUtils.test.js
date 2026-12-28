import assert from "node:assert/strict"
import test from "node:test"

import { buildReportsViewRows, esInformeProfesional, filterReportsViewRows } from "./reportsViewUtils.js"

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

test("básicos y profesionales (28-12-2026): el renderizador «-pro» decide, y la copia lo hereda", () => {
  assert.equal(esInformeProfesional({ id: "daily-km-pro" }), true)
  assert.equal(esInformeProfesional({ id: "mi-copia", pdfRenderer: "daily-km-pro" }), true)
  assert.equal(esInformeProfesional({ id: "daily-km-basic", pdfRenderer: "daily-km-basic" }), false)
  const rows = buildReportsViewRows({
    reportTemplates: [T("km", "Kilometraje"), T("km-pro", "Kilometraje pro", { pdfRenderer: "km-pro" })],
    categoryLabelById: new Map([["operacion", "Operación"]]),
  })
  assert.deepEqual(nombres(filterReportsViewRows({ reportRows: rows, selectedLevel: "pro" })), ["Kilometraje pro"])
  assert.deepEqual(nombres(filterReportsViewRows({ reportRows: rows, selectedLevel: "basic" })), ["Kilometraje"])
  assert.equal(filterReportsViewRows({ reportRows: rows }).length, 2)
})
