/**
 * LA UNICA FORMA DE DESCARGAR UN ARCHIVO EN LA PLATAFORMA.
 *
 * Bajar un blob desde JavaScript tiene dos trampas, y las dos fallan en
 * silencio: no aparece el archivo, no aparece el dialogo y no hay error en
 * consola.
 *
 *   1. El enlace tiene que estar EN EL DOCUMENTO. Un `click()` sobre un
 *      elemento suelto funciona en Chrome y no hace nada en Firefox.
 *
 *   2. La URL del blob NO se puede revocar en el mismo tick. Revocarla ahi
 *      cancela la descarga antes de que el navegador alcance a leer el
 *      blob, y un informe de varios MB tarda.
 *
 * El 05-10-2026 habia SEIS copias de esto en la plataforma --auditoria,
 * reportes, itinerarios, offline, geocercas-- cada una distinta y NINGUNA
 * con las dos cosas bien: cuatro no agregaban el enlace al documento y
 * tres revocaban al instante. Por eso vive una sola vez.
 *
 * Los `doc.save()` de jsPDF quedan como estan: esa es la funcion de la
 * libreria, que ya lo hace bien, y no una copia que mantengamos nosotros.
 */

/* Un minuto. Las copias viejas usaban 1000 ms, que para un informe de
 * 7 MB en una maquina cargada puede no alcanzar. Mientras tanto son unos
 * MB de memoria; perderlos es mejor que no descargar. */
const ESPERA_PARA_REVOCAR_MS = 60000

/**
 * Baja un Blob, un ArrayBuffer o un Uint8Array con el nombre dado.
 *
 * `tipo` solo hace falta cuando no se pasa un Blob ya armado.
 */
export const descargarArchivo = (contenido, nombre, tipo = "application/octet-stream") => {
  if (typeof document === "undefined") return

  const blob = contenido instanceof Blob ? contenido : new Blob([contenido], { type: tipo })
  const url = URL.createObjectURL(blob)
  const enlace = document.createElement("a")

  enlace.href = url
  enlace.download = nombre
  enlace.rel = "noopener"
  enlace.style.display = "none"

  document.body.appendChild(enlace)
  enlace.click()
  document.body.removeChild(enlace)

  // `unref` donde exista (Node, en las pruebas): sin eso el temporizador
  // mantiene vivo el proceso un minuto despues de terminar.
  const temporizador = setTimeout(() => URL.revokeObjectURL(url), ESPERA_PARA_REVOCAR_MS)
  if (typeof temporizador?.unref === "function") temporizador.unref()
}

/**
 * Abre una URL que ya existe --una firmada de S3, por ejemplo-- para que
 * el navegador la baje. No hay blob que revocar.
 */
export const descargarDesdeUrl = (url, nombre = "") => {
  if (typeof document === "undefined" || !url) return

  const enlace = document.createElement("a")

  enlace.href = url
  if (nombre) enlace.download = nombre
  enlace.rel = "noopener"
  enlace.style.display = "none"

  document.body.appendChild(enlace)
  enlace.click()
  document.body.removeChild(enlace)
}
