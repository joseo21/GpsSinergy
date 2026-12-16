/**
 * EL archivo, uno solo, para la pantalla y para la descarga.
 *
 * Hasta el 02-10-2026 habia dos caminos: el PDF y el Excel se generaban al
 * exportar, y la vista previa dibujaba una tabla HTML armada aparte desde
 * `reportRows`. Con los informes viejos la diferencia no se notaba --los
 * dos eran mas o menos la misma tabla-- pero con el Kilometraje diario la
 * pantalla mostraba 100 filas, una por vehiculo y sin direcciones, y el
 * archivo descargado traia 573, una por dia y vehiculo, con direccion de
 * inicio y de fin. Mas los graficos y el calendario, que la pantalla no
 * dibujaba nunca.
 *
 * Dos caminos que hay que mantener iguales a mano terminan distintos. El
 * dia que se agregue una columna al PDF, nadie se va a acordar de la
 * pantalla, y el usuario va a ver una cosa y recibir otra.
 *
 * Aca se genera UNA vez. La pantalla muestra ESOS bytes --el PDF en un
 * visor, el Excel leyendo las celdas del libro generado-- y la descarga
 * entrega los mismos. No hay forma de que difieran, porque no hay dos
 * cosas que comparar.
 */

import { VERSION_BASICO } from "./dailyKmReportService.js"
import { fijarHuella } from "./huellaDePdf.js"
import {
  TIPO_EXCEL,
  TIPO_PDF,
  descargarBytes,
  leerHojas,
  revocarUrl,
  urlDeBytes,
} from "./artefactos.js"

/* Los nombres que ya usa la pantalla, sobre el modulo comun. */
const urlDelPdf = (a) => urlDeBytes(a.pdfBytes, TIPO_PDF)
const descargarPdf = (a) => descargarBytes(a.pdfBytes, TIPO_PDF, `${a.filename}.pdf`)
const descargarExcel = (a) => descargarBytes(a.excelBytes, TIPO_EXCEL, `${a.filename}.xlsx`)

/**
 * Las celdas del libro YA GENERADO, para que la pantalla las muestre.
 *
 * Se leen del objeto `workbook`, no del modelo: si se armaran desde el
 * modelo volveriamos a tener dos caminos, que es justo el problema.
 */

/**
 * Genera el PDF y el Excel del informe, una sola vez.
 *
 * Devuelve los BYTES, no los documentos: son los mismos que se descargan,
 * y tenerlos como bytes hace imposible que la pantalla muestre un render
 * distinto del que se guarda.
 */
export const buildDailyKmArtifacts = async (report, opciones = {}) => {
  const [{ jsPDF }, { autoTable }, pdf, { buildDailyKmWorkbook }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    import("./dailyKmPdf.js"),
    import("./dailyKmExcel.js"),
  ])

  if (opciones.soloExcel) {
    const libro = await buildDailyKmWorkbook(report)
    return { excelBytes: new Uint8Array(await libro.xlsx.writeBuffer()), hojas: leerHojas(libro) }
  }

  const render =
    report.version === VERSION_BASICO ? pdf.renderDailyKmBasicPdf : pdf.renderDailyKmProPdf
  const doc = await render({ jsPDF, autoTable, report })
  // Fecha e identificador derivados del informe: sin esto, el mismo
  // informe generado dos veces sale con bytes distintos y no se puede
  // comparar con el que manda el generador programado.
  fijarHuella(doc, report)

  const pdfBytes = new Uint8Array(doc.output("arraybuffer"))

  // Sin Excel: la vista previa arma solo el PDF y el libro se arma al apretar
  // «Exportar Excel» (16-12-2026). Por defecto, los dos (el programado).
  const workbook = opciones.excel === false ? null : await buildDailyKmWorkbook(report)
  const excelBytes = workbook ? new Uint8Array(await workbook.xlsx.writeBuffer()) : null

  return {
    filename: report.filename,
    pdfBytes,
    paginas: doc.getNumberOfPages(),
    excelBytes,
    // Lo que la pantalla dibuja para el Excel: las celdas del libro generado.
    hojas: workbook ? leerHojas(workbook) : null,
  }
}

export { descargarPdf, descargarExcel, urlDelPdf, revocarUrl }
