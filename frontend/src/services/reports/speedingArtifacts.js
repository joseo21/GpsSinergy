/**
 * EL archivo de excesos, uno solo, para la pantalla y para la descarga.
 *
 * Mismo principio que `dailyKmArtifacts`: se genera una vez y la pantalla
 * muestra esos bytes. Dos caminos que hay que mantener iguales a mano
 * terminan distintos -- ya pasó con el kilometraje, donde la pantalla
 * mostraba 100 filas y el archivo 573.
 */

import { VERSION_BASICO } from "./speedingService.js"
import { fijarHuella } from "./huellaDePdf.js"
import { leerHojas, descargarBytes, urlDeBytes, revocarUrl } from "./artefactos.js"

export const buildSpeedingArtifacts = async (report) => {
  const [{ jsPDF }, { autoTable }, pdf, { buildSpeedingWorkbook }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    import("./speedingPdf.js"),
    import("./speedingExcel.js"),
  ])

  const render =
    report.version === VERSION_BASICO ? pdf.renderSpeedingBasicPdf : pdf.renderSpeedingProPdf
  const doc = await render({ jsPDF, autoTable, report })
  // Fecha e identificador derivados del informe: sin esto, el mismo
  // informe generado dos veces sale con bytes distintos y no se puede
  // comparar con el que manda el generador programado.
  fijarHuella(doc, report)

  const pdfBytes = new Uint8Array(doc.output("arraybuffer"))

  const workbook = await buildSpeedingWorkbook(report)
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
