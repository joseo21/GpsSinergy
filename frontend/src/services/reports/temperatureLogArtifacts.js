/**
 * El PDF y el Excel del registro de temperatura, generados UNA vez.
 *
 * Mismo camino que los demás: la pantalla muestra estos bytes y la
 * descarga entrega estos bytes. No hay un segundo render en ningún lado.
 */

import { leerHojas, descargarBytes, urlDeBytes, revocarUrl } from "./artefactos.js"
import { fijarHuella } from "./huellaDePdf.js"

export const buildTemperatureLogArtifacts = async (report, opciones = {}) => {
  const [{ jsPDF }, { autoTable }, pdf, { buildTemperatureLogWorkbook }] =
    await Promise.all([
      import("jspdf"),
      import("jspdf-autotable"),
      import("./temperatureLogPdf.js"),
      import("./temperatureLogExcel.js"),
    ])

  if (opciones.soloExcel) {
    const libro = await buildTemperatureLogWorkbook(report)
    return { excelBytes: new Uint8Array(await libro.xlsx.writeBuffer()), hojas: leerHojas(libro) }
  }

  const doc = await pdf.renderTemperatureLogPdf({ jsPDF, autoTable, report })
  // Fecha e identificador derivados del informe: sin esto el mismo
  // informe generado dos veces sale con bytes distintos y no se puede
  // comparar con el que manda el generador programado.
  fijarHuella(doc, report)

  const pdfBytes = new Uint8Array(doc.output("arraybuffer"))

  // Sin Excel: la vista previa arma solo el PDF y el libro se arma al apretar
  // «Exportar Excel» (16-12-2026). Por defecto, los dos (el programado).
  const workbook = opciones.excel === false ? null : await buildTemperatureLogWorkbook(report)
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
