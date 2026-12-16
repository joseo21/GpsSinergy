/**
 * EL archivo de eventos de reglas, uno solo, para la pantalla, la
 * descarga y el programado. Mismo principio que `speedingArtifacts`.
 */

import { VERSION_BASICO } from "./ruleEventsService.js"
import { fijarHuella } from "./huellaDePdf.js"
import { leerHojas, descargarBytes, urlDeBytes, revocarUrl } from "./artefactos.js"

export const buildRuleEventsArtifacts = async (report, opciones = {}) => {
  const [{ jsPDF }, { autoTable }, pdf, { buildRuleEventsWorkbook }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    import("./ruleEventsPdf.js"),
    import("./ruleEventsExcel.js"),
  ])

  if (opciones.soloExcel) {
    const libro = await buildRuleEventsWorkbook(report)
    return { excelBytes: new Uint8Array(await libro.xlsx.writeBuffer()), hojas: leerHojas(libro) }
  }

  const render =
    report.version === VERSION_BASICO ? pdf.renderRuleEventsBasicPdf : pdf.renderRuleEventsProPdf
  const doc = await render({ jsPDF, autoTable, report })
  fijarHuella(doc, report)

  const pdfBytes = new Uint8Array(doc.output("arraybuffer"))
  // Sin Excel: la vista previa arma solo el PDF y el libro se arma al apretar
  // «Exportar Excel» (16-12-2026). Por defecto, los dos (el programado).
  const workbook = opciones.excel === false ? null : await buildRuleEventsWorkbook(report)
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
