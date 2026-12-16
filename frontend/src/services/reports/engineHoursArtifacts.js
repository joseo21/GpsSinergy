/**
 * El PDF y el Excel de horas de motor, generados UNA vez.
 *
 * Mismo camino que el kilometraje y los excesos: la pantalla muestra
 * estos bytes y la descarga entrega estos bytes. No hay un segundo
 * render en ningun lado.
 */

import { leerHojas, descargarBytes, urlDeBytes, revocarUrl } from "./artefactos.js"
import { fijarHuella } from "./huellaDePdf.js"
import { VERSION_BASICO } from "./engineHoursService.js"

export const buildEngineHoursArtifacts = async (report, opciones = {}) => {
  const [{ jsPDF }, { autoTable }, pdf, { buildEngineHoursWorkbook }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    import("./engineHoursPdf.js"),
    import("./engineHoursExcel.js"),
  ])

  if (opciones.soloExcel) {
    const libro = await buildEngineHoursWorkbook(report)
    return { excelBytes: new Uint8Array(await libro.xlsx.writeBuffer()), hojas: leerHojas(libro) }
  }

  const render =
    report.version === VERSION_BASICO
      ? pdf.renderEngineHoursBasicPdf
      : pdf.renderEngineHoursProPdf

  const doc = await render({ jsPDF, autoTable, report })
  // Fecha e identificador derivados del informe: sin esto, el mismo
  // informe generado dos veces sale con bytes distintos y no se puede
  // comparar con el que manda el generador programado.
  fijarHuella(doc, report)

  const pdfBytes = new Uint8Array(doc.output("arraybuffer"))

  // Sin Excel: la vista previa arma solo el PDF y el libro se arma al apretar
  // «Exportar Excel» (16-12-2026). Por defecto, los dos (el programado).
  const workbook = opciones.excel === false ? null : await buildEngineHoursWorkbook(report)
  const excelBytes = workbook ? new Uint8Array(await workbook.xlsx.writeBuffer()) : null

  return {
    filename: report.filename,
    pdfBytes,
    paginas: doc.getNumberOfPages(),
    excelBytes,
    hojas: workbook ? leerHojas(workbook) : null,
  }
}

export { descargarBytes, urlDeBytes, revocarUrl }
