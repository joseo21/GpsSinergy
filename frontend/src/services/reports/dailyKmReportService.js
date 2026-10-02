/**
 * Kilometraje diario: arma el informe y lo exporta.
 *
 * Dos versiones que el usuario elige:
 *
 *   basico        una fila por dia y vehiculo, con direcciones y
 *                 subtotales. Es el listado.
 *   profesional   el informe de cliente, con indicadores, graficos,
 *                 calendario y hallazgos.
 *
 * Las dos leen EL MISMO modelo. Que la version profesional recalculara
 * algo por su cuenta seria la forma de que el total del listado y el de
 * la portada no coincidan.
 */

import {
  buildDailySummaryModel,
  buildObservations,
} from "../../utils/reports/daily/dailySummaryModel.js"
import { formatearEmision } from "../../utils/formatoHora.js"
import { traerResumenDiario } from "./dailySummaryService.js"

export const VERSION_BASICO = "basico"
export const VERSION_PROFESIONAL = "profesional"

const MESES_LARGOS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
]

const etiquetaDeFecha = (clave) => {
  const [a, m, d] = String(clave).split("-")
  return `${Number(d)} de ${MESES_LARGOS[Number(m) - 1]} de ${a}`
}

export const etiquetaDePeriodo = (desde, hasta) => {
  if (!desde || !hasta) return ""
  return desde === hasta
    ? etiquetaDeFecha(desde)
    : `${etiquetaDeFecha(desde)} al ${etiquetaDeFecha(hasta)}`
}

/* La fecha de emision sale del formateador unico: hora de Chile siempre. */
export const emitidoAhora = (ahora = new Date()) => formatearEmision(ahora)

const nombreDeArchivo = (desde, hasta, version) =>
  `kilometraje-diario-${version}-${desde}${hasta !== desde ? `_${hasta}` : ""}`

/**
 * Trae los datos y arma el informe.
 *
 * `resumenes` permite pasar las filas ya traidas (lo usan las pruebas y
 * el generador programado, que no tiene sesion de navegador).
 */
export const buildDailyKmReport = async ({
  desde,
  hasta,
  empresa,
  clientLabel = "",
  version = VERSION_PROFESIONAL,
  resumenes = null,
  assets = [],
  ahora = new Date(),
} = {}) => {
  const datos = resumenes
    ? { desde, hasta, filas: resumenes, calculadoAlVuelo: [] }
    : await traerResumenDiario({ desde, hasta, empresa })

  const model = buildDailySummaryModel({
    resumenes: datos.filas,
    desde: datos.desde,
    hasta: datos.hasta,
    assets,
  })

  return {
    version,
    title: "Kilometraje diario",
    periodLabel: etiquetaDePeriodo(datos.desde, datos.hasta),
    clientLabel,
    issuedAtLabel: emitidoAhora(ahora),
    subtitle:
      `${model.totals.assets} ${model.totals.assets === 1 ? "vehículo" : "vehículos"} · ` +
      `${model.totals.moved} con recorrido · ${model.totals.days} ` +
      `${model.totals.days === 1 ? "día" : "días"}`,
    filename: nombreDeArchivo(datos.desde, datos.hasta, version),
    model,
    observations: buildObservations(model),
    calculadoAlVuelo: datos.calculadoAlVuelo,
  }
}

/** El documento, sin bajarlo: lo usan las pruebas y la vista previa. */
export const buildDailyKmPdfDoc = async ({ report: previo, ...opciones } = {}) => {
  const report = previo || (await buildDailyKmReport(opciones))
  const [{ jsPDF }, { autoTable }, pdf] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    import("./dailyKmPdf.js"),
  ])

  const render =
    report.version === VERSION_BASICO ? pdf.renderDailyKmBasicPdf : pdf.renderDailyKmProPdf

  return { report, doc: await render({ jsPDF, autoTable, report }) }
}

export const exportDailyKmPdf = async (opciones = {}) => {
  const { report, doc } = await buildDailyKmPdfDoc(opciones)

  doc.save(`${report.filename}.pdf`)

  return report
}

/** El Excel, en el mismo informe que se vio en pantalla. */
export const exportDailyKmExcel = async ({ report: previo, ...opciones } = {}) => {
  const report = previo || (await buildDailyKmReport(opciones))
  const { buildDailyKmWorkbook } = await import("./dailyKmExcel.js")
  const libro = await buildDailyKmWorkbook(report)
  const buffer = await libro.xlsx.writeBuffer()

  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  })
  const url = URL.createObjectURL(blob)
  const enlace = document.createElement("a")

  enlace.href = url
  enlace.download = `${report.filename}.xlsx`
  enlace.click()
  URL.revokeObjectURL(url)

  return report
}
