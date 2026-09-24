import { pedirAutenticado } from "../auth/apiAuthAdapter.js"

/**
 * Que parte del periodo pedido sigue en linea.
 *
 * La regla vive en la API y no aca: el generador de reportes programados
 * es otro proceso en otro lenguaje y consulta el mismo endpoint, asi que
 * hay una sola verdad sobre si un periodo esta archivado.
 */

const SIN_AVISO = { estado: "en-linea", mensaje: null, archivadoHasta: null }

export const consultarCoberturaHistorial = async (desde, hasta) => {
  const d = desde instanceof Date ? desde : new Date(desde)
  const h = hasta instanceof Date ? hasta : new Date(hasta)

  if (Number.isNaN(d.getTime()) || Number.isNaN(h.getTime())) return SIN_AVISO

  try {
    const query = new URLSearchParams({ desde: d.toISOString(), hasta: h.toISOString() })

    return (await pedirAutenticado(`/api/history/cobertura?${query}`)) || SIN_AVISO
  } catch {
    // Si la consulta del aviso falla, el informe se muestra igual. Un
    // aviso que no se pudo traer no puede tapar los datos que si estan.
    return SIN_AVISO
  }
}

export const hayAvisoDeArchivo = (cobertura) =>
  Boolean(cobertura?.mensaje) && cobertura.estado !== "en-linea"
