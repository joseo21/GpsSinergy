import { getReportBrandImageDataUrl } from "../../utils/reports/export/reportBranding.js"
import { downloadBlob } from "../itinerarios/itineraryExportFormatUtils.js"
import { parseMaintenanceOrderCost } from "../../utils/maintenance/maintenanceOrderSummary.js"
import { formatearDia, formatearFechaHoraCorta } from "../../utils/formatoHora.js"
import { conUnidad, formatearNumero, leerNumero } from "../../utils/numeros/numeroChileno.js"

// EL HISTORIAL COMPLETO DE UN VEHICULO (24-11-2026, pedido del usuario): su
// servicio estaba escrito y ningun boton lo usaba. Con los formatos de la
// plataforma: dias dd-mm-aaaa, hora de Chile en 24 h, lecturas con punto de
// miles y su unidad, montos en pesos chilenos; y el ESTADO de cada OT, porque
// el historial lleva las finalizadas y las anuladas.
const headers = ["OT", "Mantencion", "Fecha de cierre", "Lectura de cierre", "Criterio", "Responsable", "Taller", "Costo estimado", "Costo real", "Fecha limite de ejecucion", "Estado"]
const reportDate = (value, time = false) => {
  if (!value) return "Sin registro"
  const text = String(value)
  if (/^\d{2}-\d{2}-\d{4}/.test(text)) return text
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return formatearDia(text, "Sin registro")
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) return time ? formatearFechaHoraCorta(text, "Sin registro") : formatearDia(formatearFechaIso(text), "Sin registro")
  return text
}
// El dia de Chile de un instante (no el dia UTC del texto).
const formatearFechaIso = (texto) => {
  const fecha = new Date(texto)
  return Number.isNaN(fecha.getTime()) ? texto : new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Santiago" }).format(fecha)
}
const unidadDe = (order) => (order.readingSourceLabel === "Horometro" ? "horas" : order.readingSourceLabel === "Fecha/Hora" ? "" : "km")
const lectura = (order) => {
  const v = order.closingReading
  if (v == null || String(v).trim() === "") return "Sin registro"
  const n = typeof v === "number" ? v : leerNumero(String(v))
  if (typeof n !== "number" || !Number.isFinite(n)) return String(v)
  return unidadDe(order) ? conUnidad(n, unidadDe(order), { decimales: 1 }) : formatearNumero(n, { decimales: 1 })
}
/*
 * EL HISTORIAL DE TODA LA FLOTA (28-12-2026, orders-1): sin un activo elegido
 * los botones ya no quedan apagados. La hoja no cambia de forma (sus columnas
 * van de la B a la L): la segunda columna dice el vehiculo y la mantencion.
 */
const encabezados = (flota) => (flota ? headers.map((h, i) => (i === 1 ? "Vehículo · Mantención" : h)) : headers)
const nombreDeVehiculo = (order) => [order.plate, order.assetName].filter(Boolean).join(" ") || "Sin vehículo"
const values = (order, getStatusLabel = (s) => s, flota = false) => [order.id, flota ? `${nombreDeVehiculo(order)} · ${order.job}` : order.job, reportDate(order.closedAt, true), lectura(order), order.readingSourceLabel === "Fecha/Hora" ? "Tiempo" : order.readingSourceLabel, order.closedBy || order.owner, order.workshop, parseMaintenanceOrderCost(order.estimatedCost), parseMaintenanceOrderCost(order.actualCost), reportDate(order.scheduledDate), getStatusLabel(order.status)]
const pesos = (n) => `$ ${formatearNumero(n, { decimales: 0 })}`
const generatedAt = () => formatearFechaHoraCorta(new Date())

export const createMaintenanceHistoryWorkbook = async (orders, vehicle, context = {}) => {
  const module = await import("exceljs")
  const ExcelJS = module.default || module
  const workbook = new ExcelJS.Workbook()
  workbook.creator = "Sinergy Group"
  const sheet = workbook.addWorksheet("Historial")
  const widths = [32, 34, 24, 20, 16, 23, 23, 19, 19, 25, 16]
  const zoom = 85
  const targetWidth = Number(context.reportWidthPx) > 0 ? Number(context.reportWidthPx) : 1800
  const scale = Math.max(.8, ((targetWidth * 1.02 / (zoom / 100)) - 52 - widths.length * 5) / (widths.reduce((sum, width) => sum + width, 0) * 7))
  sheet.columns = [3, ...widths.map(width => Math.round(width * scale * 100) / 100), 3].map(width => ({ width }))
  sheet.properties.defaultRowHeight = 18
  sheet.views = [{ showGridLines: false, state: "frozen", ySplit: 9, zoomScale: 85 }]
  sheet.mergeCells("B1:B3")
  sheet.getCell("B1").border = { right: { style: "thin", color: { argb: "FFD8E0EB" } } }
  const brand = await getReportBrandImageDataUrl().catch(() => "")
  if (brand) {
    const imageId = workbook.addImage({ base64: brand, extension: "png" })
    sheet.addImage(imageId, { tl: { col: 1.15, row: .3 }, ext: { width: 160, height: 51 } })
  }
  sheet.mergeCells("C1:L2")
  sheet.getCell("C1").value = "HISTORIAL DE MANTENCIONES DEL VEHICULO"
  sheet.getCell("C1").font = { name: "Calibri", size: 16, bold: true, color: { argb: "FF102372" } }
  sheet.getCell("C1").alignment = { vertical: "middle", indent: 1, wrapText: true }
  sheet.mergeCells("C3:E3")
  sheet.getCell("C3").value = "Informe de ejecuciones"
  sheet.getCell("C3").border = { right: { style: "thin", color: { argb: "FFD8E0EB" } } }
  sheet.mergeCells("F3:L3")
  sheet.getCell("F3").value = `Generado: ${generatedAt()}`
  for (const address of ["C3", "F3"]) {
    sheet.getCell(address).font = { name: "Calibri", size: 9, color: { argb: "FF526B94" } }
    sheet.getCell(address).alignment = { vertical: "middle", indent: 1 }
  }
  for (let row = 1; row <= 3; row += 1) sheet.getRow(row).height = row === 3 ? 20 : 18
  for (const row of [4, 5, 8]) sheet.getRow(row).height = 6
  for (let column = 2; column <= 12; column += 1) sheet.getCell(4, column).border = { bottom: { style: "medium", color: { argb: column > 10 ? "FFFF6600" : "FF102372" } } }
  sheet.mergeCells("B6:L6")
  sheet.getCell("B6").value = [vehicle.plate, vehicle.assetName, vehicle.companyName].filter(Boolean).join(" | ")
  sheet.getCell("B6").font = { size: 11, bold: true, color: { argb: "FF102372" } }
  sheet.getCell("B6").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCE7F4" } }
  sheet.getCell("B6").alignment = { vertical: "middle", indent: 1 }
  sheet.getCell("B6").border = { top: { style: "medium", color: { argb: "FFFF6600" } } }
  sheet.getRow(6).height = 28
  sheet.mergeCells("B7:L7")
  sheet.getCell("B7").value = `${orders.length} ordenes en el historial | Costo real total: ${pesos(orders.reduce((sum, order) => sum + parseMaintenanceOrderCost(order.actualCost), 0))}`
  sheet.getCell("B7").font = { name: "Calibri", size: 9, color: { argb: "FF526B94" } }
  sheet.getCell("B7").alignment = { vertical: "middle", indent: 1 }
  sheet.getRow(7).height = 22
  sheet.getRow(9).values = [undefined, ...encabezados(context.flota)]
  sheet.getRow(9).height = 28
  sheet.getRow(9).eachCell(cell => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF102372" } }
    cell.font = { size: 9, bold: true, color: { argb: "FFFFFFFF" } }
    cell.alignment = { wrapText: true, vertical: "middle", horizontal: "left", indent: 1 }
  })
  orders.forEach((order, index) => {
    const row = sheet.getRow(index + 10)
    row.values = [undefined, ...values(order, context.getStatusLabel, context.flota).map(value => value ?? "Sin registro")]
    row.height = 26
    row.eachCell(cell => {
      cell.font = { name: "Calibri", size: 9, color: { argb: "FF102372" } }
      cell.alignment = { wrapText: true, vertical: "middle", horizontal: "left", indent: 1 }
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: index % 2 ? "FFF7F9FC" : "FFFFFFFF" } }
      cell.border = { bottom: { style: "thin", color: { argb: "FFD8E0EB" } } }
    })
    for (const column of [9, 10]) row.getCell(column).alignment = { vertical: "middle", horizontal: "right", indent: 1 }
  })
  sheet.getColumn(9).numFmt = '"$" #,##0'
  sheet.getColumn(10).numFmt = '"$" #,##0'
  sheet.autoFilter = "B9:L9"
  sheet.pageSetup = { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "1:9", printArea: `A1:M${Math.max(10, orders.length + 9)}` }
  sheet.headerFooter.oddFooter = "&LSinergy Group&RPagina &P de &N"
  for (let column = 14; column <= 16384; column += 1) sheet.getColumn(column).hidden = true
  return workbook
}

export const createMaintenanceHistoryPdf = async (orders, vehicle, context = {}) => {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")])
  const document = new jsPDF({ orientation: "landscape" })
  const brand = await getReportBrandImageDataUrl().catch(() => "")
  const generated = generatedAt()
  autoTable(document, {
    startY: 43, margin: { top: 43, bottom: 17, left: 14, right: 14 }, theme: "grid",
    head: [encabezados(context.flota)], body: orders.map(order => values(order, context.getStatusLabel, context.flota).map((value, index) => index === 7 || index === 8 ? pesos(value) : String(value ?? "Sin registro"))),
    styles: { fontSize: 7.5, cellPadding: 2.5, textColor: [16, 35, 114], overflow: "linebreak" },
    headStyles: { fillColor: [16, 35, 114], textColor: [255, 255, 255], fontStyle: "bold" }, showHead: "everyPage",
    alternateRowStyles: { fillColor: [247, 249, 252] }, rowPageBreak: "avoid",
    willDrawPage: () => {
      if (brand) document.addImage(brand, "PNG", 14, 7, 38, 12, undefined, "FAST")
      document.setFontSize(13)
      document.setFont("helvetica", "bold")
      document.setTextColor(16, 35, 114)
      document.text(context.flota ? "HISTORIAL DE MANTENCIONES DE LA FLOTA" : "HISTORIAL DE MANTENCIONES DEL VEHICULO", 63, 13)
      document.setFontSize(8)
      document.setFont("helvetica", "normal")
      document.text(`Generado: ${generated}`, 63, 21)
      document.setDrawColor(255, 102, 0)
      document.line(14, 28, 283, 28)
      document.text(document.splitTextToSize(`${[vehicle.plate, vehicle.assetName].filter(Boolean).join(" | ")} | ${orders.length} ordenes | Costo real: ${pesos(orders.reduce((sum, order) => sum + parseMaintenanceOrderCost(order.actualCost), 0))}`, 269), 14, 35)
    },
  })
  const pages = document.getNumberOfPages()
  for (let page = 1; page <= pages; page += 1) {
    document.setPage(page)
    document.setFontSize(8)
    document.text(`Sinergy Group | Pagina ${page} de ${pages}`, 283, 204, { align: "right" })
  }
  return document
}

export const exportMaintenanceHistory = async (orders, vehicle, format, context = {}) => {
  const filename = context.flota ? "historial-flota" : `historial-${String(vehicle.plate || "vehiculo").replace(/[^a-z0-9-]/gi, "_")}`
  if (format === "pdf") {
    const document = await createMaintenanceHistoryPdf(orders, vehicle, context)
    // Por descargarArchivo, como todas las descargas: `save()` de jsPDF no
    // descargaba nada en Firefox (05-10-2026).
    downloadBlob(document.output("blob"), `${filename}.pdf`)
  } else {
    const workbook = await createMaintenanceHistoryWorkbook(orders, vehicle, context)
    const buffer = await workbook.xlsx.writeBuffer()
    downloadBlob(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${filename}.xlsx`)
  }
}
