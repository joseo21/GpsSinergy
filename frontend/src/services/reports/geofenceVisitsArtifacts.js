/**
 * EL archivo de visitas a geocercas, uno solo, para la pantalla, la
 * descarga y el programado. Mismo principio que `ruleEventsArtifacts`.
 */

import { VERSION_BASICO } from "./geofenceVisitsService.js"
import { fijarHuella } from "./huellaDePdf.js"
import { leerHojas, descargarBytes, urlDeBytes, revocarUrl } from "./artefactos.js"

export const buildGeofenceVisitsArtifacts = async (report, opciones = {}) => {
  const [{ jsPDF }, { autoTable }, pdf, { buildGeofenceVisitsWorkbook }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    import("./geofenceVisitsPdf.js"),
    import("./geofenceVisitsExcel.js"),
  ])

  if (opciones.soloExcel) {
    const libro = await buildGeofenceVisitsWorkbook(report)
    return { excelBytes: new Uint8Array(await libro.xlsx.writeBuffer()), hojas: leerHojas(libro) }
  }

  const render = report.version === VERSION_BASICO
    ? pdf.renderGeofenceVisitsBasicPdf : pdf.renderGeofenceVisitsProPdf
  const doc = await render({ jsPDF, autoTable, report })
  fijarHuella(doc, report)

  const pdfBytes = new Uint8Array(doc.output("arraybuffer"))
  // Sin Excel: la vista previa arma solo el PDF y el libro se arma al apretar
  // «Exportar Excel» (16-12-2026). Por defecto, los dos (el programado).
  const workbook = opciones.excel === false ? null : await buildGeofenceVisitsWorkbook(report)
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
