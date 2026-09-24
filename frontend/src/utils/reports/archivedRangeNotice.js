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

/** El archivo historico esta atendiendo otra consulta. */
export const ARCHIVO_OCUPADO = "archivo-ocupado"

/**
 * Por que no se pudo traer el historial de un activo.
 *
 * Un 503 del archivo NO es "no hay datos": es "ahora no, proba de
 * nuevo". Devolver una lista vacia y callarse hace que el usuario crea
 * que el vehiculo no reporto nada en ese periodo.
 */
export const describirFalloDeHistorial = (error) => {
  if (!error) return null

  if (error.status === 503) {
    return {
      clase: ARCHIVO_OCUPADO,
      titulo: "El archivo histórico está ocupado",
      mensaje:
        error.message ||
        "Hay otra consulta al archivo en curso. Probá de nuevo en un momento.",
      reintentable: true,
    }
  }

  return {
    clase: "error",
    titulo: "No se pudo traer el historial",
    mensaje: error.message || "Error desconocido",
    reintentable: false,
  }
}

/**
 * El aviso de que la lista se corto en el tope.
 *
 * Mostrar 50.000 filas sin decir que habia 312.000 deja al que mira
 * creyendo que vio el periodo entero, que es peor que no mostrar nada.
 */
export const buildTruncationNotice = ({ mostradas, totales, limite }) => {
  if (!totales || !mostradas || totales <= mostradas) return null

  const f = (n) => Number(n).toLocaleString("es-CL")

  return {
    titulo: "Se muestra una parte del período",
    mensaje:
      `Se muestran ${f(mostradas)} de ${f(totales)} registros ` +
      `(tope de ${f(limite || mostradas)}). Acotá el rango para verlo completo, ` +
      `o exportá el período, que sale dividido por mes.`,
    mostradas,
    totales,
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
