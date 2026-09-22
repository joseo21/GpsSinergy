/**
 * Que columnas ofrecerle al usuario segun lo que el equipo manda.
 *
 * El selector ofrecia TODAS a cualquier equipo, incluidas las del CAN en
 * dispositivos sin CAN: se encendian y quedaban vacias. Quien las prendio
 * no tiene como saber si el equipo no lo manda o si la plataforma se
 * rompio.
 *
 * Vive aparte porque lo usan las dos tablas -- Activos e Itinerarios --
 * con filas de forma distinta: en una cada fila es un activo con su
 * ultimo estado, en la otra un punto de un recorrido. La pregunta es la
 * misma; lo que cambia es sobre que filas se hace.
 */

const tieneAlgo = (valor) => {
  return valor !== null && valor !== undefined && valor !== "" && valor !== 0
}

/**
 * @param columns catalogo completo
 * @param rows filas sobre las que preguntar
 * @param reportedVariables nombres que el equipo mando (de `io_extra`)
 * @param options.multiDay si el rango abarca mas de un dia
 * @param options.hasPeriod si estas filas son un tramo con inicio y fin
 */
export const columnasDisponibles = (
  columns = [],
  { rows = [], reportedVariables = new Set(), multiDay = true, hasPeriod = true } = {},
) => {
  return columns.filter((columna) => {
    /*
     * "Fecha" con el rango en un solo dia repite lo que ya dice el
     * encabezado y ocupa ancho al pedo.
     */
    if (columna.key === "dateLabel") return multiDay

    // Lo acumulado necesita un inicio. Sin tramo no hay desde donde.
    if (columna.requiresPeriod && !hasPeriod) return false

    if (columna.requiresVariable) {
      return columna.requiresVariable.split("|").some((variable) => reportedVariables.has(variable))
    }

    if (columna.requiresField) {
      const nombres = columna.requiresField.split("|")

      return rows.some((fila) => nombres.some((nombre) => tieneAlgo(fila?.[nombre])))
    }

    return true
  })
}
