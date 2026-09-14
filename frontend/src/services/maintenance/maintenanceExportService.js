/**
 * Llevarse la flota en Excel o en PDF.
 *
 * Los dos archivos salen del mismo modelo (`maintenanceExportUtils`), asi
 * que no pueden decir cosas distintas, y de la misma marca que el resto
 * de los reportes: mismo azul, mismo logo, mismo pie.
 *
 * Las dos librerias se cargan a pedido. Nadie abre Mantenciones para
 * exportar, asi que exceljs y jspdf no tienen por que viajar en el
 * bundle de la pantalla.
 */

import {
  MAINTENANCE_EXPORT_COLUMNS,
  buildMaintenanceExportContext,
  buildMaintenanceExportFilename,
  buildMaintenanceExportRows,
} from "../../utils/maintenance/maintenanceExportUtils.js"
import {
  REPORT_BRAND,
  getReportBrandImageDataUrl,
} from "../../utils/reports/export/reportBranding.js"
import { downloadBlob } from "../itinerarios/itineraryExportFormatUtils.js"

/* El mismo semaforo de la pantalla, en los formatos que pide cada libreria. */
const ESTADO_EXCEL = {
  vencida: { fondo: "FFFDECEC", texto: "FFB32E2E" },
  proxima: { fondo: "FFFEF6E7", texto: "FF9A6300" },
  "al-dia": { fondo: "FFEAF7EE", texto: "FF0B7A32" },
  "en-taller": { fondo: "FFEAF0FC", texto: "FF1D4ED8" },
  "sin-lectura": { fondo: "FFF1F5F9", texto: "FF475569" },
  "sin-configurar": { fondo: "FFF1F5F9", texto: "FF64748B" },
}

const ESTADO_PDF = {
  vencida: [179, 46, 46],
  proxima: [154, 99, 0],
  "al-dia": [11, 122, 50],
  "en-taller": [29, 78, 216],
  "sin-lectura": [71, 85, 105],
  "sin-configurar": [100, 116, 139],
}

const PDF_COLORS = {
  navy: [16, 35, 114],
  orange: [255, 102, 0],
  white: [255, 255, 255],
  slate: [100, 116, 139],
  light: [248, 250, 252],
  border: [216, 222, 232],
  text: [23, 32, 51],
}

const HEX_NAVY = "FF102372"

const preparar = (opciones) => ({
  filas: buildMaintenanceExportRows(opciones.rows),
  contexto: buildMaintenanceExportContext(opciones),
})

/* El logo es opcional: que falte no puede dejar a nadie sin su archivo. */
const logoOpcional = async () => {
  try {
    return await getReportBrandImageDataUrl()
  } catch {
    return ""
  }
}

// ---------------------------------------------------------------------
// EXCEL
// ---------------------------------------------------------------------

/**
 * El libro, sin bajarlo. Separado del `export` para poder abrirlo en una
 * prueba con datos de la base y mirar que quedo en cada celda.
 */
export const createMaintenanceFleetWorkbook = async (opciones = {}) => {
  const { filas, contexto } = preparar(opciones)
  const excelModule = await import("exceljs")
  const ExcelJS = excelModule.default || excelModule
  const workbook = new ExcelJS.Workbook()

  workbook.creator = REPORT_BRAND.name
  workbook.created = new Date()
  workbook.subject = contexto.title

  const hoja = workbook.addWorksheet("Mantenciones", {
    views: [{ state: "frozen", ySplit: 6, activeCell: "A7", showGridLines: false }],
    pageSetup: {
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.3, right: 0.3, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
    },
  })

  hoja.columns = MAINTENANCE_EXPORT_COLUMNS.map((columna) => ({
    key: columna.key,
    width: columna.width,
  }))

  const ultima = String.fromCharCode(64 + MAINTENANCE_EXPORT_COLUMNS.length)

  // Banda de marca, con el logo si esta.
  hoja.mergeCells(`A1:${ultima}1`)
  hoja.mergeCells(`A2:${ultima}2`)
  hoja.mergeCells(`A3:${ultima}3`)
  hoja.mergeCells(`A4:${ultima}4`)
  hoja.getRow(1).height = 26
  hoja.getRow(2).height = 16
  hoja.getRow(3).height = 15
  hoja.getRow(4).height = 15

  const imagen = await logoOpcional()

  if (imagen) {
    const idImagen = workbook.addImage({ base64: imagen, extension: "png" })

    hoja.addImage(idImagen, { tl: { col: 0.2, row: 0.2 }, ext: { width: 132, height: 46 } })
  }

  const titulo = hoja.getCell("A1")

  titulo.value = contexto.title
  titulo.font = { name: "Arial", size: 15, bold: true, color: { argb: HEX_NAVY } }
  titulo.alignment = { vertical: "middle", horizontal: "right" }

  const subtitulo = hoja.getCell("A2")

  subtitulo.value = contexto.subtitle
  subtitulo.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF475569" } }
  subtitulo.alignment = { vertical: "middle", horizontal: "right" }

  const desglose = hoja.getCell("A3")

  desglose.value = contexto.breakdown
  desglose.font = { name: "Arial", size: 9, color: { argb: "FF64748B" } }
  desglose.alignment = { vertical: "middle", horizontal: "right" }

  const generado = hoja.getCell("A4")

  generado.value = `Generado: ${contexto.generatedAt}`
  generado.font = { name: "Arial", size: 9, color: { argb: "FF94A3B8" } }
  generado.alignment = { vertical: "middle", horizontal: "right" }

  const cabecera = hoja.getRow(6)

  cabecera.values = MAINTENANCE_EXPORT_COLUMNS.map((columna) => columna.label)
  cabecera.height = 22
  cabecera.eachCell((celda) => {
    celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEX_NAVY } }
    celda.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } }
    celda.alignment = { vertical: "middle", horizontal: "center" }
  })

  filas.forEach((fila, indice) => {
    const registro = hoja.addRow(
      MAINTENANCE_EXPORT_COLUMNS.map((columna) => {
        const valor = fila[columna.key]

        // Vacio, no cero: el equipo que no reporta no recorrio 0 km.
        return valor === null || valor === undefined ? "" : valor
      }),
    )

    registro.height = 18

    registro.eachCell((celda, numero) => {
      const columna = MAINTENANCE_EXPORT_COLUMNS[numero - 1]

      celda.font = { name: "Arial", size: 10, color: { argb: "FF172033" } }
      celda.alignment = {
        vertical: "middle",
        horizontal: columna?.numeric ? "right" : "left",
        wrapText: false,
      }
      celda.border = {
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
      }

      if (columna?.numeric) celda.numFmt = "#,##0"

      if (indice % 2 === 1) {
        celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } }
      }

      if (columna?.key === "estado") {
        const tono = ESTADO_EXCEL[fila.status] || ESTADO_EXCEL["sin-configurar"]

        celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: tono.fondo } }
        celda.font = { name: "Arial", size: 10, bold: true, color: { argb: tono.texto } }
        celda.alignment = { vertical: "middle", horizontal: "center" }
      }
    })
  })

  hoja.autoFilter = `A6:${ultima}6`
  hoja.pageSetup.printTitlesRow = "1:6"
  hoja.headerFooter = {
    oddFooter: `&L&"Arial"&9${REPORT_BRAND.name}&C&"Arial"&9Página &P de &N&R&"Arial"&9Mantenciones`,
  }

  return workbook
}

export const exportMaintenanceFleetExcel = async (opciones = {}) => {
  const workbook = await createMaintenanceFleetWorkbook(opciones)
  const buffer = await workbook.xlsx.writeBuffer()

  downloadBlob(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    buildMaintenanceExportFilename("xlsx", opciones.generatedAt || new Date()),
  )
}

// ---------------------------------------------------------------------
// PDF
// ---------------------------------------------------------------------

export const createMaintenanceFleetPdfDoc = async (opciones = {}) => {
  const { filas, contexto } = preparar(opciones)
  const [{ jsPDF }, { autoTable }, imagen] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    logoOpcional(),
  ])

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" })
  const ancho = doc.internal.pageSize.getWidth()
  const alto = doc.internal.pageSize.getHeight()

  doc.setFillColor(...PDF_COLORS.navy)
  doc.rect(0, 0, ancho, 28, "F")
  doc.setFillColor(...PDF_COLORS.orange)
  doc.rect(0, 28, ancho, 1.5, "F")

  if (imagen) {
    try {
      doc.addImage(imagen, "PNG", 10, 4.5, 44, 15.5, undefined, "FAST")
    } catch {
      // Sin logo el reporte sale igual.
    }
  }

  doc.setTextColor(...PDF_COLORS.white)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(15)
  doc.text(contexto.title, 68, 13)

  doc.setFont("helvetica", "normal")
  doc.setFontSize(7.5)
  doc.setTextColor(226, 232, 240)
  doc.text(contexto.subtitle, 68, 19.5)

  doc.setTextColor(...PDF_COLORS.orange)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(6.5)
  doc.text("GENERADO", ancho - 12, 11.5, { align: "right" })

  doc.setTextColor(...PDF_COLORS.white)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(8)
  doc.text(contexto.generatedAt, ancho - 12, 17, { align: "right" })

  if (contexto.breakdown) {
    doc.setTextColor(...PDF_COLORS.slate)
    doc.setFont("helvetica", "bold")
    doc.setFontSize(8)
    doc.text(contexto.breakdown, 12, 36)
  }

  autoTable(doc, {
    startY: contexto.breakdown ? 40 : 35,
    margin: { left: 12, right: 12, bottom: 14 },
    head: [MAINTENANCE_EXPORT_COLUMNS.map((columna) => columna.label)],
    body: filas.map((fila) => {
      return MAINTENANCE_EXPORT_COLUMNS.map((columna) => {
        const valor = fila[columna.key]

        if (valor === null || valor === undefined || valor === "") return "—"

        return columna.numeric ? new Intl.NumberFormat("es-CL").format(valor) : String(valor)
      })
    }),
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 2,
      overflow: "linebreak",
      textColor: PDF_COLORS.text,
      lineColor: PDF_COLORS.border,
      lineWidth: 0.15,
      minCellHeight: 7,
      valign: "middle",
    },
    headStyles: {
      fillColor: PDF_COLORS.navy,
      textColor: PDF_COLORS.white,
      fontStyle: "bold",
      halign: "center",
    },
    alternateRowStyles: { fillColor: PDF_COLORS.light },
    columnStyles: MAINTENANCE_EXPORT_COLUMNS.reduce((estilos, columna, indice) => {
      if (columna.numeric) estilos[indice] = { halign: "right" }
      if (columna.key === "estado") estilos[indice] = { halign: "center", fontStyle: "bold" }

      return estilos
    }, {}),
    // El estado va con su color tambien impreso: un PDF en blanco y
    // negro sigue distinguiendolo por la palabra, pero en pantalla el
    // color es lo que hace que se encuentre sin leer la tabla entera.
    didParseCell: (datos) => {
      if (datos.section !== "body") return

      const columna = MAINTENANCE_EXPORT_COLUMNS[datos.column.index]

      if (columna?.key !== "estado") return

      const fila = filas[datos.row.index]

      datos.cell.styles.textColor = ESTADO_PDF[fila?.status] || ESTADO_PDF["sin-configurar"]
    },
  })

  const paginas = doc.getNumberOfPages()

  for (let pagina = 1; pagina <= paginas; pagina += 1) {
    doc.setPage(pagina)
    doc.setDrawColor(...PDF_COLORS.border)
    doc.line(12, alto - 9, ancho - 12, alto - 9)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(7.5)
    doc.setTextColor(...PDF_COLORS.slate)
    doc.text(`${REPORT_BRAND.name} · ${contexto.rowCount} vehículos`, 12, alto - 4.5)
    doc.text(`Página ${pagina} de ${paginas}`, ancho - 12, alto - 4.5, { align: "right" })
  }

  return doc
}

export const exportMaintenanceFleetPdf = async (opciones = {}) => {
  const doc = await createMaintenanceFleetPdfDoc(opciones)

  doc.save(buildMaintenanceExportFilename("pdf", opciones.generatedAt || new Date()))
}
