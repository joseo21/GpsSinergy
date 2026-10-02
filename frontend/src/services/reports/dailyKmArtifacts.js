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

/**
 * Las celdas del libro YA GENERADO, para que la pantalla las muestre.
 *
 * Se leen del objeto `workbook`, no del modelo: si se armaran desde el
 * modelo volveriamos a tener dos caminos, que es justo el problema.
 */
const leerHojas = (workbook) => {
  return workbook.worksheets.map((hoja) => {
    const filas = []

    hoja.eachRow({ includeEmpty: false }, (fila) => {
      const celdas = []
      // `fila.cellCount` cuenta hasta la ultima celda con contenido; las
      // combinadas devuelven el valor en la primera y null en el resto,
      // que es exactamente lo que hay que mostrar.
      for (let i = 1; i <= Math.max(fila.cellCount, hoja.columnCount); i += 1) {
        const c = fila.getCell(i)
        const v = c.value
        celdas.push({
          valor:
            v === null || v === undefined
              ? ""
              : typeof v === "object" && "result" in v
                ? v.result
                : typeof v === "object" && "richText" in v
                  ? v.richText.map((t) => t.text).join("")
                  : v,
          numero: typeof v === "number",
          // El encabezado del libro lleva relleno azul; se usa para que la
          // pantalla lo muestre como encabezado y no como un dato mas.
          encabezado: c.fill?.fgColor?.argb === "FF102372",
        })
      }
      filas.push(celdas)
    })

    return { nombre: hoja.name, filas }
  })
}

/**
 * Genera el PDF y el Excel del informe, una sola vez.
 *
 * Devuelve los BYTES, no los documentos: son los mismos que se descargan,
 * y tenerlos como bytes hace imposible que la pantalla muestre un render
 * distinto del que se guarda.
 */
export const buildDailyKmArtifacts = async (report) => {
  const [{ jsPDF }, { autoTable }, pdf, { buildDailyKmWorkbook }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    import("./dailyKmPdf.js"),
    import("./dailyKmExcel.js"),
  ])

  const render =
    report.version === VERSION_BASICO ? pdf.renderDailyKmBasicPdf : pdf.renderDailyKmProPdf
  const doc = await render({ jsPDF, autoTable, report })
  const pdfBytes = new Uint8Array(doc.output("arraybuffer"))

  const workbook = await buildDailyKmWorkbook(report)
  const excelBytes = new Uint8Array(await workbook.xlsx.writeBuffer())

  return {
    filename: report.filename,
    pdfBytes,
    paginas: doc.getNumberOfPages(),
    excelBytes,
    // Lo que la pantalla dibuja para el Excel: las celdas del libro generado.
    hojas: leerHojas(workbook),
  }
}

/** Una URL para el visor de la pantalla. Quien la pide la revoca. */
export const urlDelPdf = (artefactos) => {
  return URL.createObjectURL(new Blob([artefactos.pdfBytes], { type: "application/pdf" }))
}

/* Cada generacion deja un objeto en memoria que el navegador no suelta
 * solo mientras la pestaña vive. Un informe de 2,5 MB abierto veinte veces
 * son 50 MB que no vuelven. */
export const revocarUrl = (url) => {
  if (url) URL.revokeObjectURL(url)
}

const bajar = (bytes, tipo, nombre) => {
  const url = URL.createObjectURL(new Blob([bytes], { type: tipo }))
  const enlace = document.createElement("a")

  enlace.href = url
  enlace.download = nombre
  enlace.click()
  URL.revokeObjectURL(url)
}

/* Las dos descargas entregan los bytes que la pantalla ya mostro. */
export const descargarPdf = (artefactos) =>
  bajar(artefactos.pdfBytes, "application/pdf", `${artefactos.filename}.pdf`)

export const descargarExcel = (artefactos) =>
  bajar(
    artefactos.excelBytes,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    `${artefactos.filename}.xlsx`,
  )
