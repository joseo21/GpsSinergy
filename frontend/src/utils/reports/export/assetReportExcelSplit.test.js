import assert from "node:assert/strict"
import test from "node:test"

import ExcelJS from "exceljs"

import { buildReportDataWorksheet } from "./assetReportExcelUtils.js"
import { MAX_FILAS_POR_HOJA } from "./monthlySplit.js"

const COLUMNAS = [
  { key: "fecha", label: "Fecha" },
  { key: "timestamp", label: "Hora" },
  { key: "patente", label: "Patente" },
]

const filas = (n, mes) =>
  Array.from({ length: n }, (_, i) => ({
    timestamp: `2026-${mes}-${String((i % 27) + 1).padStart(2, "0")}T10:00:00Z`,
    values: { fecha: `2026-${mes}-01`, timestamp: "10:00:00", patente: "ABCD12" },
  }))

/*
 * El build NO detecta un import que falta: `partirPorMes` sin importar
 * compila igual y revienta recien cuando alguien exporta. Esta prueba
 * EJECUTA el armado de la planilla, que es la unica forma de saberlo.
 */
test("armar la planilla no revienta (el import existe de verdad)", () => {
  const wb = new ExcelJS.Workbook()

  buildReportDataWorksheet(wb, {
    template: { name: "Prueba" },
    reportColumns: COLUMNAS,
    reportRows: filas(10, "01"),
    generatedAt: "24-09-2026 10:00:00",
  })

  assert.equal(wb.worksheets.length, 1, "pocas filas: una sola hoja")
})

test("un informe largo se parte en hojas por mes", () => {
  const wb = new ExcelJS.Workbook()
  // Un mes por hoja: se arma justo por encima del maximo para que el
  // corte ocurra de verdad, sin generar un millon de filas.
  const porMes = Math.ceil((MAX_FILAS_POR_HOJA + 3) / 3)

  buildReportDataWorksheet(wb, {
    template: { name: "Prueba" },
    reportColumns: COLUMNAS,
    reportRows: [...filas(porMes, "01"), ...filas(porMes, "02"), ...filas(porMes, "03")],
    generatedAt: "24-09-2026 10:00:00",
  })

  assert.equal(wb.worksheets.length, 3, "una hoja por mes")
  assert.deepEqual(
    wb.worksheets.slice(1).map((h) => h.name),
    ["Febrero 2026", "Marzo 2026"],
    "las hojas extra llevan el nombre del mes, no 'Hoja2'",
  )
  const total = wb.worksheets.reduce(
    (n, h, i) => n + h.rowCount - (i === 0 ? 5 : 1), 0)
  assert.equal(total, porMes * 3, "no se puede perder una fila al partir")
})
