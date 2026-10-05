import { descargarArchivo } from "../../utils/descargarArchivo.js"
/**
 * Lo que comparten los informes que generan su propio archivo.
 *
 * `leerHojas` lee las celdas del libro YA GENERADO. Si se armaran desde el
 * modelo volveriamos a tener dos caminos, que es el problema que este
 * modulo existe para cerrar.
 */

export const leerHojas = (workbook) => {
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
 * Una URL para el VISOR de la pantalla. No es una descarga: el PDF se
 * muestra en un iframe y la URL vive mientras el informe este abierto,
 * asi que la revoca quien la pidio.
 */
export const urlDeBytes = (bytes, tipo = "application/pdf") =>
  URL.createObjectURL(new Blob([bytes], { type: tipo }))

/* Cada generacion deja un objeto en memoria que el navegador no suelta
 * solo mientras la pestaña vive. Un informe de 2,5 MB abierto veinte veces
 * son 50 MB que no vuelven. */
export const revocarUrl = (url) => {
  if (url) URL.revokeObjectURL(url)
}

/* La descarga vive en `utils/descargarArchivo.js`, una sola vez para toda
 * la plataforma. Se reexporta con este nombre porque es el que ya usan los
 * informes. */
export const descargarBytes = (bytes, tipo, nombre) =>
  descargarArchivo(new Blob([bytes], { type: tipo }), nombre)

export const TIPO_PDF = "application/pdf"
export const TIPO_EXCEL =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
