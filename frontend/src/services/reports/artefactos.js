import { descargarArchivo } from "../../utils/descargarArchivo.js"
/**
 * Lo que comparten los informes que generan su propio archivo.
 *
 * `leerHojas` lee las celdas del libro YA GENERADO. Si se armaran desde el
 * modelo volveriamos a tener dos caminos, que es el problema que este
 * modulo existe para cerrar.
 */

/*
 * CUANTAS FILAS LEE LA VISTA PREVIA, por hoja.
 *
 * Una previa es una previa: nadie recorre doscientas mil filas en un
 * modal de media pantalla. Pero hasta el 09-10-2026 esto leia TODAS las
 * celdas del libro y armaba un objeto por cada una -- con el registro
 * de temperatura de una semana son 738.000 objetos, y eso era el grueso
 * de lo que congelaba Firefox.
 *
 * El ARCHIVO no cambia: se genera igual y se baja entero. Lo que se
 * acota es lo que la pantalla materializa para mostrar.
 */
export const TOPE_FILAS_PREVIA = 500

export const leerHojas = (workbook, { tope = TOPE_FILAS_PREVIA } = {}) => {
  return workbook.worksheets.map((hoja) => {
    const filas = []
    const total = hoja.rowCount
    /*
     * `columnCount` UNA VEZ POR HOJA, no por celda.
     *
     * En ExcelJS no es un campo: es un getter que RECORRE TODAS LAS
     * FILAS para quedarse con la más ancha. Llamarlo adentro del bucle
     * de celdas convertía leer 500 filas en 20 millones de operaciones:
     * 17 s para una hoja de 10.928 filas, con el tope ya puesto. Es la
     * mitad larga de lo que congelaba Firefox.
     */
    const anchoDeLaHoja = hoja.columnCount

    /*
     * `getRow(i)` hasta el tope, y NO `eachRow`: `eachRow` recorre la
     * hoja entera aunque adentro se salteen las filas, y recorrerla es
     * justamente lo caro. Medido el 09-10-2026 con una hoja de 10.928
     * filas: 20,6 s recorriendola para leer 500.
     */
    for (let n = 1; n <= Math.min(total, tope); n += 1) {
      const fila = hoja.getRow(n)
      if (!fila || !fila.cellCount) continue
      const celdas = []
      // `fila.cellCount` cuenta hasta la ultima celda con contenido; las
      // combinadas devuelven el valor en la primera y null en el resto,
      // que es exactamente lo que hay que mostrar.
      for (let i = 1; i <= Math.max(fila.cellCount, anchoDeLaHoja); i += 1) {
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
    }

    return { nombre: hoja.name, filas, total }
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
