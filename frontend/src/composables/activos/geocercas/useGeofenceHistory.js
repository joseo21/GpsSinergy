import { avisarPedido } from "../../../utils/red/pedidoCortado.js"
import { ref, shallowRef } from "vue"

import { construirHistorialDeGeocerca } from "../../../utils/activos/geofenceEventUtils.js"
import {
  precargarHistorial,
  crearProveedorDeHistorial,
} from "../../../services/activos/apiHistoryService.js"

/**
 * Historial de una geocerca: quien entro, quien salio, quien se desvio.
 *
 * El panel que muestra esto ya estaba construido entero y no lo abria
 * nadie: su unica fuente era `buildMockGeofenceHistory`, que inventaba
 * seis eventos con vehiculos al azar y fecha fija. Aca los eventos se
 * calculan sobre las posiciones reales que devuelve /api/history.
 *
 * Se pide el rango una sola vez para todos los activos y despues se
 * calcula en memoria: el historial ya viene con cache por activo y
 * rango, asi que volver a abrir el panel con el mismo rango no vuelve a
 * pedir nada.
 *
 * LIMITE: esto NO es evaluacion continua. Muestra lo que ocurrio en el
 * rango que se consulta. Los eventos en vivo necesitan calcularse en el
 * servidor -- la tabla `geofence_events` esta declarada en el esquema
 * pero nadie la escribe todavia.
 */

const rangoPorDefecto = () => {
  const hasta = new Date()
  const desde = new Date(hasta)

  desde.setDate(desde.getDate() - 6)

  const comoFecha = (fecha) => {
    return [
      fecha.getFullYear(),
      String(fecha.getMonth() + 1).padStart(2, "0"),
      String(fecha.getDate()).padStart(2, "0"),
    ].join("-")
  }

  return { desde: comoFecha(desde), hasta: comoFecha(hasta) }
}

export function useGeofenceHistory() {
  const eventos = shallowRef([])
  const cargando = ref(false)
  const error = ref(null)

  /**
   * Los activos se acotan a los que la geocerca tiene asignados; si no
   * tiene ninguno, se miran todos los de la empresa. Una geocerca sin
   * asignaciones vigila a toda la flota, que es como la interpreta el
   * resto de la aplicacion.
   */
  const activosDeLaGeocerca = (geocerca, activos) => {
    const asignados = new Set((geocerca?.assetIds || []).map((id) => String(id)))

    if (!asignados.size) return activos

    return activos.filter((activo) => asignados.has(String(activo.id)))
  }

  const cargar = async ({ geocerca, activos = [], desde, hasta } = {}) => {
    if (!geocerca?.type) {
      eventos.value = []

      return eventos.value
    }

    const rango = desde && hasta ? { desde, hasta } : rangoPorDefecto()
    const seleccionados = activosDeLaGeocerca(geocerca, activos)

    if (!seleccionados.length) {
      eventos.value = []

      return eventos.value
    }

    cargando.value = true
    error.value = null

    try {
      await precargarHistorial({ assets: seleccionados, ...rango })

      const traer = crearProveedorDeHistorial(rango)

      eventos.value = construirHistorialDeGeocerca({
        geocerca,
        recorridos: seleccionados.map((activo) => ({ activo, puntos: traer(activo) })),
      })
    } catch (e) {
      error.value = e.message
      avisarPedido("[geocercas] no se pudo armar el historial:", e)
      eventos.value = []
    } finally {
      cargando.value = false
    }

    return eventos.value
  }

  const limpiar = () => {
    eventos.value = []
    error.value = null
  }

  return { eventos, cargando, error, cargar, limpiar }
}
