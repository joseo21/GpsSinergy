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


/** Una URL para el visor de la pantalla. Quien la pide la revoca. */
export const urlDeBytes = (bytes, tipo = "application/pdf") =>
  URL.createObjectURL(new Blob([bytes], { type: tipo }))

/* Cada generacion deja un objeto en memoria que el navegador no suelta
 * solo mientras la pestaña vive. Un informe de 2,5 MB abierto veinte veces
 * son 50 MB que no vuelven. */
export const revocarUrl = (url) => {
  if (url) URL.revokeObjectURL(url)
}

export const descargarBytes = (bytes, tipo, nombre) => {
  const url = urlDeBytes(bytes, tipo)
  const enlace = document.createElement("a")

  enlace.href = url
  enlace.download = nombre
  enlace.rel = "noopener"
  enlace.style.display = "none"

  /*
   * DOS COSAS QUE PARECEN DE ADORNO Y NO LO SON. Sin ellas el boton no
   * descarga nada: ni archivo ni dialogo, y sin error en consola.
   *
   * 1. El enlace tiene que estar EN EL DOCUMENTO. Un `click()` sobre un
   *    elemento suelto funciona en Chrome y no hace nada en Firefox.
   *
   * 2. La URL del blob NO se puede revocar en el mismo tick. Revocarla
   *    ahi cancela la descarga antes de que el navegador alcance a leer
   *    el blob, y un informe de 7 MB tarda. Se revoca despues, con un
   *    minuto de margen: mientras tanto son unos MB de memoria, y
   *    perderlos es mejor que no descargar.
   */
  document.body.appendChild(enlace)
  enlace.click()
  document.body.removeChild(enlace)

  // `unref` donde exista (Node): sin eso el temporizador mantiene vivo el
  // proceso un minuto despues de terminar. En el navegador no existe y no
  // hace falta.
  const temporizador = setTimeout(() => revocarUrl(url), 60000)
  if (typeof temporizador?.unref === "function") temporizador.unref()
}

export const TIPO_PDF = "application/pdf"
export const TIPO_EXCEL =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
