/**
 * «EXPORTAR EXCEL» DE AUDITORIA (28-12-2026, funcion autorizada «g»), ademas
 * del CSV: las MISMAS filas que el CSV --lo que el filtro muestra--, con la
 * fecha en dd-mm-aaaa y 24 h de Chile (formatearFechaHoraCorta).
 */
import { descargarArchivo } from "../../utils/descargarArchivo.js"
import { nombreDeDescarga } from "../../utils/reports/nombreDeDescarga.js"

export const COLUMNAS_AUDITORIA = ["Fecha", "Usuario", "Empresa", "Módulo", "Acción", "Entidad", "Estado", "Detalle"]

export const exportarAuditoriaExcel = async ({ filas, empresa, filtros, desde, hasta }) => {
  const ExcelJS = (await import("exceljs")).default || (await import("exceljs"))
  const libro = new ExcelJS.Workbook()
  const hoja = libro.addWorksheet("Auditoría")
  hoja.addRow([`Auditoría · ${empresa || "Sinergy"}`]).font = { bold: true, size: 13 }
  hoja.addRow([`${filas.length.toLocaleString("es-CL")} ${filas.length === 1 ? "registro" : "registros"}${filtros ? ` · ${filtros}` : ""}`])
  hoja.addRow([])
  const encabezado = hoja.addRow(COLUMNAS_AUDITORIA)
  encabezado.font = { bold: true, color: { argb: "FFFFFFFF" } }
  encabezado.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF102372" } } })
  for (const fila of filas) hoja.addRow(fila.map((v) => (v == null ? "" : String(v))))
  hoja.columns.forEach((col, i) => { col.width = [18, 26, 24, 18, 22, 28, 12, 60][i] || 14 })
  hoja.views = [{ state: "frozen", ySplit: 4 }]
  const bytes = await libro.xlsx.writeBuffer()
  const nombre = nombreDeDescarga({ informe: "Auditoria", empresa: empresa || "Sinergy", desde, hasta, extension: "xlsx" })
  descargarArchivo(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), nombre)
  return nombre
}
