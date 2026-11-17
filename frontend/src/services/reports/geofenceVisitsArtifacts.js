/**
 * EL archivo de visitas a geocercas, uno solo, para la pantalla, la
 * descarga y el programado. Mismo principio que `ruleEventsArtifacts`.
 */

import { VERSION_BASICO } from "./geofenceVisitsService.js"
import { fijarHuella } from "./huellaDePdf.js"
import { leerHojas, descargarBytes, urlDeBytes, revocarUrl } from "./artefactos.js"

export const buildGeofenceVisitsArtifacts = async (report) => {
  const [{ jsPDF }, { autoTable }, pdf, { buildGeofenceVisitsWorkbook }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    import("./geofenceVisitsPdf.js"),
    import("./geofenceVisitsExcel.js"),
  ])

  const render = report.version === VERSION_BASICO
    ? pdf.renderGeofenceVisitsBasicPdf : pdf.renderGeofenceVisitsProPdf
  const doc = await render({ jsPDF, autoTable, report })
  fijarHuella(doc, report)

  const pdfBytes = new Uint8Array(doc.output("arraybuffer"))
  const workbook = await buildGeofenceVisitsWorkbook(report)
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
