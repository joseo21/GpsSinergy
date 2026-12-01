import { avisarPedido } from "../../utils/red/pedidoCortado.js"
import { ref, shallowRef } from "vue"

import { pedirAutenticado } from "../auth/apiAuthAdapter.js"

/**
 * Catalogo de variables del equipo (GET /api/io-definitions).
 *
 * Es la misma tabla `io_definitions` con la que la API nombra y escala
 * los IO al ingestar, asi que los `name` de aca son exactamente las
 * claves que aparecen en `io_extra` de cada posicion. Sin este catalogo
 * el selector de columnas solo podia ofrecer los campos ya formateados
 * que arma el reporte (velocidad, km acumulados, temperatura), y no las
 * variables que el equipo realmente manda.
 *
 * Se pide una sola vez: son unas doscientas filas que casi nunca cambian.
 */

const definiciones = shallowRef([])
const cargando = ref(false)
const error = ref(null)
let carga = null

/**
 * El modelo llega escrito de varias formas segun como se dio de alta el
 * equipo ("FMC130", "teltonika-fmc130", "FMC650"). Se compara por la
 * parte alfanumerica en mayusculas.
 */
export const normalizarModelo = (modelo) => {
  const limpio = String(modelo ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
  const coincidencia = limpio.match(/FM[A-Z]?\d{3,4}/)

  return coincidencia ? coincidencia[0] : limpio
}

export const cargarDefinicionesIo = async () => {
  if (carga) return carga

  cargando.value = true
  error.value = null

  carga = pedirAutenticado("/api/io-definitions")
    .then((filas) => {
      definiciones.value = filas || []
      return definiciones.value
    })
    .catch((e) => {
      error.value = e.message
      avisarPedido("[variables] catalogo no disponible:", e, "warn")
      // Se limpia para que un fallo de red no deje el catalogo vacio
      // para siempre: el proximo intento vuelve a pedirlo.
      carga = null
      return []
    })
    .finally(() => {
      cargando.value = false
    })

  return carga
}

/** Definiciones de un modelo, sin las que viajan en columna propia. */
export const definicionesDeModelo = (modelo) => {
  const buscado = normalizarModelo(modelo)

  if (!buscado) return []

  return definiciones.value.filter((definicion) => {
    return normalizarModelo(definicion.modelo) === buscado && !definicion.column
  })
}

export const useIoDefinitions = () => {
  return {
    definiciones,
    cargando,
    error,
    cargar: cargarDefinicionesIo,
    definicionesDeModelo,
  }
}
