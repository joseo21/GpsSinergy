/**
 * El PDF y el Excel de consumo, generados UNA vez.
 *
 * Mismo camino que los demas: la pantalla muestra estos bytes y la
 * descarga entrega estos bytes. No hay un segundo render en ningun lado.
 */

import { leerHojas, descargarBytes, urlDeBytes, revocarUrl } from "./artefactos.js"
import { fijarHuella } from "./huellaDePdf.js"
import { VERSION_BASICO } from "./fuelService.js"

export const buildFuelArtifacts = async (report, opciones = {}) => {
  const [{ jsPDF }, { autoTable }, pdf, { buildFuelWorkbook }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    import("./fuelPdf.js"),
    import("./fuelExcel.js"),
  ])

  if (opciones.soloExcel) {
    const libro = await buildFuelWorkbook(report)
    return { excelBytes: new Uint8Array(await libro.xlsx.writeBuffer()), hojas: leerHojas(libro) }
  }

  const render =
    report.version === VERSION_BASICO ? pdf.renderFuelBasicPdf : pdf.renderFuelProPdf

  const doc = await render({ jsPDF, autoTable, report })
  // Fecha e identificador derivados del informe: sin esto el mismo
  // informe generado dos veces sale con bytes distintos y no se puede
  // comparar con el que manda el generador programado.
  fijarHuella(doc, report)

  const pdfBytes = new Uint8Array(doc.output("arraybuffer"))

  // Sin Excel: la vista previa arma solo el PDF y el libro se arma al apretar
  // «Exportar Excel» (16-12-2026). Por defecto, los dos (el programado).
  const workbook = opciones.excel === false ? null : await buildFuelWorkbook(report)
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
