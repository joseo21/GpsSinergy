/**
 * La descarga de un informe programado.
 *
 * La API devuelve una URL FIRMADA y no el archivo: un informe pesa varios
 * MB y atravesarlo por la API ocuparia uno de los dos workers todo ese
 * rato. El permiso se verifica alla, antes de firmar.
 *
 * El enlace vive cinco minutos, asi que se usa enseguida y no se guarda.
 */

import { pedirAutenticado } from "../auth/apiAuthAdapter.js"

export const descargarCorrida = async (runId, formato = "pdf") => {
  const { url } = await pedirAutenticado(
    `/api/report-runs/${runId}/archivo?formato=${formato}`,
  )

  if (!url) throw new Error("La API no devolvió un enlace de descarga")

  // El enlace tiene que estar EN EL DOCUMENTO: un `click()` sobre un
  // elemento suelto funciona en Chrome y no hace nada en Firefox. Aca la
  // URL es de S3 --con `Content-Disposition: attachment`-- asi que no hay
  // blob que revocar.
  const a = document.createElement("a")
  a.href = url
  a.rel = "noopener"
  a.style.display = "none"
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
}

/** Como se lee un juego de parametros en la pantalla. */
export const describirParametros = (parametros) => {
  const p = parametros || {}
  if (!Object.keys(p).length) return ""

  const partes = []
  if (p.limite) {
    partes.push(`límite ${p.limite} km/h`)
  } else if ("limite" in p) {
    // Distinto de "no tiene parametros": aca eligio los configurados.
    partes.push("límites por tipo de vehículo")
  }
  if (typeof p.duracion === "number") {
    partes.push(
      p.duracion === 0
        ? "sin duración mínima"
        : p.duracion >= 60
          ? `mínimo ${p.duracion / 60} min`
          : `mínimo ${p.duracion} s`,
    )
  }
  if (p.de_la_tabla) {
    partes.push("calculado de lo registrado")
  }

  return partes.join(" · ")
}
