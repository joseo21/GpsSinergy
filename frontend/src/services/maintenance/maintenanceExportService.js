/**
 * Llevarse la flota en Excel o en PDF.
 *
 * No dibuja nada: arma el informe con `buildMaintenanceReportModel` y lo
 * manda por el mismo motor que usa Reportes. Antes esto tenia sus
 * propias cabeceras, sus propios colores y su propio pie; eran dos
 * informes de la misma empresa que no se parecian.
 *
 * Las librerias pesadas se cargan a pedido: nadie abre Mantenciones para
 * exportar.
 */

import { buildMaintenanceReportModel } from "../../utils/reports/export/maintenanceReportModel.js"
import { downloadBlob } from "../itinerarios/itineraryExportFormatUtils.js"

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

export const buildMaintenanceReport = buildMaintenanceReportModel

export const exportMaintenanceFleetPdf = async (opciones = {}) => {
  const informe = buildMaintenanceReportModel(opciones)
  const { exportItineraryPdfReport } = await import("../itinerarios/itineraryExportService.js")

  await exportItineraryPdfReport(informe)
}

export const createMaintenanceFleetWorkbook = async (opciones = {}) => {
  const informe = buildMaintenanceReportModel(opciones)
  const { createItineraryExcelWorkbook } = await import("../itinerarios/itineraryExportService.js")

  return createItineraryExcelWorkbook(informe, null)
}

export const exportMaintenanceFleetExcel = async (opciones = {}) => {
  const informe = buildMaintenanceReportModel(opciones)
  const { createItineraryExcelWorkbook } = await import("../itinerarios/itineraryExportService.js")
  const workbook = await createItineraryExcelWorkbook(informe, null)
  const buffer = await workbook.xlsx.writeBuffer()

  downloadBlob(new Blob([buffer], { type: XLSX_MIME }), `${informe.filename}.xlsx`)
}
