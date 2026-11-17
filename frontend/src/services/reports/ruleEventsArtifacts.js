/**
 * EL archivo de eventos de reglas, uno solo, para la pantalla, la
 * descarga y el programado. Mismo principio que `speedingArtifacts`.
 */

import { VERSION_BASICO } from "./ruleEventsService.js"
import { fijarHuella } from "./huellaDePdf.js"
import { leerHojas, descargarBytes, urlDeBytes, revocarUrl } from "./artefactos.js"

export const buildRuleEventsArtifacts = async (report) => {
  const [{ jsPDF }, { autoTable }, pdf, { buildRuleEventsWorkbook }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    import("./ruleEventsPdf.js"),
    import("./ruleEventsExcel.js"),
  ])

  const render =
    report.version === VERSION_BASICO ? pdf.renderRuleEventsBasicPdf : pdf.renderRuleEventsProPdf
  const doc = await render({ jsPDF, autoTable, report })
  fijarHuella(doc, report)

  const pdfBytes = new Uint8Array(doc.output("arraybuffer"))
  const workbook = await buildRuleEventsWorkbook(report)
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
