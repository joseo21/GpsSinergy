/**
 * El aviso de periodo archivado, en el texto exacto que va a los informes.
 *
 * Vive aparte de la pantalla porque tiene que aparecer en los cuatro
 * lados -- itinerarios, informe en pantalla, exportacion y reporte
 * programado -- y en los cuatro tiene que decir lo mismo. La
 * exportacion es la que mas lo necesita: un archivo se abre sin nadie
 * al lado para explicar por que esta vacio.
 */

export const ETIQUETA_AVISO_ARCHIVO = "Período archivado"

export const buildArchivedRangeNotice = (cobertura) => {
  if (!cobertura || !cobertura.mensaje || cobertura.estado === "en-linea") return null

  return {
    estado: cobertura.estado,
    titulo:
      cobertura.estado === "archivado"
        ? "Este período ya fue archivado"
        : "Parte de este período ya fue archivada",
    mensaje: cobertura.mensaje,
    // Para que la fila de la planilla no dependa de la pantalla.
    filaExportacion: [ETIQUETA_AVISO_ARCHIVO, cobertura.mensaje],
  }
}

/**
 * Un informe vacio por archivo NO es lo mismo que un informe vacio
 * porque el equipo no reportaba, y esta es la unica funcion que lo
 * distingue. Sin ella las dos cosas se ven igual, que es el problema
 * que se esta corrigiendo.
 */
export const explicarInformeVacio = (cobertura, filas = []) => {
  if (filas.length) return null

  const aviso = buildArchivedRangeNotice(cobertura)

  if (aviso) return aviso.mensaje

  return "No hay datos para el período seleccionado: el equipo no reportó en ese rango."
}
