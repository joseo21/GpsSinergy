import {
  COLUMNAS_EXPORTACION_OFFLINE,
  buildOfflineExportRows,
} from "../../utils/activos/offlineExportModel.js"
import { formatLastReportTitle } from "../../utils/activos/lastReportLabel.js"

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

const descargar = (blob, nombre) => {
  const url = window.URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.URL.revokeObjectURL(url)
}

/**
 * La lista a Excel.
 *
 * `exceljs` se importa cuando se usa y no al cargar la pantalla: pesa mas
 * que toda la vista y la mayoria de las veces nadie exporta.
 */
export const exportarEquiposSinReporte = async (equipos = [], { empresa = "" } = {}) => {
  const { default: ExcelJS } = await import("exceljs")
  const workbook = new ExcelJS.Workbook()
  const hoja = workbook.addWorksheet("Equipos sin reporte")

  hoja.columns = COLUMNAS_EXPORTACION_OFFLINE.map((c) => ({
    header: c.label,
    key: c.key,
    width: c.key === "direccion" ? 38 : c.key === "imei" ? 20 : 18,
  }))

  const encabezado = hoja.getRow(1)
  encabezado.font = { bold: true, color: { argb: "FFFFFFFF" } }
  encabezado.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF102372" } }
  encabezado.alignment = { vertical: "middle" }

  buildOfflineExportRows(equipos).forEach((fila) => {
    const agregada = hoja.addRow(fila)

    // El corte de alimentacion se ve en la planilla igual que en pantalla:
    // quien la abre tiene que llegar a lo mismo sin leer fila por fila.
    if (fila.estado === "Corte de alimentación") {
      agregada.font = { bold: true, color: { argb: "FF9A2A2A" } }
    }
  })

  hoja.autoFilter = { from: "A1", to: { row: 1, column: COLUMNAS_EXPORTACION_OFFLINE.length } }
  hoja.views = [{ state: "frozen", ySplit: 1 }]

  const buffer = await workbook.xlsx.writeBuffer()
  const sello = formatLastReportTitle(new Date()).replace(/[: ]/g, "-")

  descargar(
    new Blob([buffer], { type: XLSX_MIME }),
    `equipos-sin-reporte${empresa ? `-${empresa}` : ""}-${sello}.xlsx`,
  )
}
