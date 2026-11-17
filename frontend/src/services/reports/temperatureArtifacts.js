/**
 * El PDF y el Excel de temperatura, generados UNA vez.
 *
 * Mismo camino que los demás: la pantalla muestra estos bytes y la
 * descarga entrega estos bytes. No hay un segundo render en ningún lado.
 */

import { leerHojas, descargarBytes, urlDeBytes, revocarUrl } from "./artefactos.js"
import { fijarHuella } from "./huellaDePdf.js"
import { VERSION_BASICO } from "./temperatureService.js"

export const buildTemperatureArtifacts = async (report) => {
  const [{ jsPDF }, { autoTable }, pdf, { buildTemperatureWorkbook }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    import("./temperaturePdf.js"),
    import("./temperatureExcel.js"),
  ])

  const render = report.version === VERSION_BASICO
    ? pdf.renderTemperatureBasicPdf
    : pdf.renderTemperatureProPdf

  const doc = await render({ jsPDF, autoTable, report })
  // Fecha e identificador derivados del informe: sin esto el mismo
  // informe generado dos veces sale con bytes distintos y no se puede
  // comparar con el que manda el generador programado.
  fijarHuella(doc, report)

  const pdfBytes = new Uint8Array(doc.output("arraybuffer"))

  const workbook = await buildTemperatureWorkbook(report)
  const excelBytes = new Uint8Array(await workbook.xlsx.writeBuffer())

  return {
    filename: report.filename,
    pdfBytes,
    paginas: doc.getNumberOfPages(),
    excelBytes,
    hojas: leerHojas(workbook),
  }
}

export { descargarBytes, urlDeBytes, revocarUrl }
