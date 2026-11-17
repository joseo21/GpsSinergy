import { descargarArchivo } from "../../utils/descargarArchivo.js"
import {
  COLUMNAS_EXPORTACION_OFFLINE,
  buildOfflineExportRows,
} from "../../utils/activos/offlineExportModel.js"
import { formatLastReportTitle } from "../../utils/activos/lastReportLabel.js"
import { formatOfflineDuration } from "../../utils/activos/offlineDuration.js"

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

const descargar = (blob, nombre) => descargarArchivo(blob, nombre)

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

/**
 * El historial a Excel: UNA FILA POR SILENCIO, filtrable, con fechas
 * absolutas. Lo que se ve en pantalla es el agrupado por equipo; en una
 * planilla sirve mas el detalle, que se puede agrupar ahi.
 */
export const exportarHistorialSinReporte = async (grupos = [], { empresa = "", periodo = "" } = {}) => {
  const { default: ExcelJS } = await import("exceljs")
  const workbook = new ExcelJS.Workbook()
  const hoja = workbook.addWorksheet("Historial de desconexiones")

  hoja.columns = [
    { header: "Equipo", key: "nombre", width: 28 },
    { header: "Patente", key: "patente", width: 12 },
    { header: "IMEI", key: "imei", width: 20 },
    { header: "Dejó de reportar", key: "inicio", width: 20 },
    { header: "Volvió a reportar", key: "fin", width: 20 },
    { header: "Tiempo sin reportar", key: "duracion", width: 20 },
  ]
  const encabezado = hoja.getRow(1)
  encabezado.font = { bold: true, color: { argb: "FFFFFFFF" } }
  encabezado.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF102372" } }

  grupos.forEach((g) =>
    g.episodios.forEach((e) =>
      hoja.addRow({
        nombre: g.nombre,
        patente: g.patente || "-",
        imei: g.imei,
        inicio: formatLastReportTitle(e.inicio),
        fin: formatLastReportTitle(e.fin),
        duracion: formatOfflineDuration(e.duracionS),
      }),
    ),
  )

  hoja.autoFilter = { from: "A1", to: { row: 1, column: 6 } }
  hoja.views = [{ state: "frozen", ySplit: 1 }]

  const buffer = await workbook.xlsx.writeBuffer()
  const sello = formatLastReportTitle(new Date()).replace(/[: ]/g, "-")

  descargar(
    new Blob([buffer], { type: XLSX_MIME }),
    `historial-sin-reporte${empresa ? `-${empresa}` : ""}${periodo ? `-${periodo}` : ""}-${sello}.xlsx`,
  )
}
