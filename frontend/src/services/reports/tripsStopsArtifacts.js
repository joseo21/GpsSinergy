/**
 * EL archivo de viajes y detenciones, uno solo, para la pantalla, la
 * descarga y el programado. Mismo principio que `geofenceVisitsArtifacts`.
 */

import { VERSION_BASICO } from "./tripsStopsService.js"
import { fijarHuella } from "./huellaDePdf.js"
import { leerHojas, descargarBytes, urlDeBytes, revocarUrl } from "./artefactos.js"

export const buildTripsStopsArtifacts = async (report) => {
  const [{ jsPDF }, { autoTable }, pdf, { buildTripsStopsWorkbook }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    import("./tripsStopsPdf.js"),
    import("./tripsStopsExcel.js"),
  ])

  const render = report.version === VERSION_BASICO
    ? pdf.renderTripsStopsBasicPdf : pdf.renderTripsStopsProPdf
  const doc = await render({ jsPDF, autoTable, report })
  fijarHuella(doc, report)

  const pdfBytes = new Uint8Array(doc.output("arraybuffer"))
  const workbook = await buildTripsStopsWorkbook(report)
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
