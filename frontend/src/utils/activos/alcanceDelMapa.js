import { avisarPedido } from "../red/pedidoCortado.js"
/**
 * El rectangulo visible del mapa, avisado al servidor con rebote.
 *
 * El servidor puede filtrar el WebSocket por lo que el usuario tiene a la
 * vista. Medido en el banco de carga con 2.049 equipos a 15 s: 34 KB/s sin
 * alcance contra 4,6 KB/s con alcance, un 86,6 % menos.
 *
 * Vive en su propio archivo y no dentro del stream por dos razones: el
 * stream necesita HTTP y un socket real para arrancar, asi que probar esto
 * ahi obligaria a un gancho de prueba en codigo de produccion; y el rebote
 * es la parte que puede salir mal en silencio.
 */

/*
 * Cuanto se espera despues del ultimo movimiento antes de avisar. Arrastrar
 * el mapa dispara decenas de eventos por segundo y cada uno hace que el
 * servidor conteste con una foto de la zona: sin rebote, mover el mapa
 * costaria mas trafico del que el alcance ahorra.
 */
export const ALCANCE_REBOTE_MS = 300

const numero = (valor) => {
  const n = Number(valor)

  return Number.isFinite(n) ? n : null
}

/**
 * Normaliza la caja. Acepta los nombres en castellano y los de Leaflet.
 *
 * Devuelve null si falta cualquiera de los cuatro: media caja no se puede
 * mandar, y el servidor la rechazaria dejando el filtro en un estado que
 * nadie pidio.
 */
export const normalizarAlcance = (caja) => {
  const norte = numero(caja?.norte ?? caja?.north)
  const sur = numero(caja?.sur ?? caja?.south)
  const este = numero(caja?.este ?? caja?.east)
  const oeste = numero(caja?.oeste ?? caja?.west)

  if ([norte, sur, este, oeste].some((v) => v === null)) return null

  return { norte, sur, este, oeste }
}

/**
 * @param getSocket  devuelve el WebSocket actual, o null si no hay.
 * @param temporizador  `setTimeout`/`clearTimeout`, inyectables para la prueba.
 */
export const crearAvisoDeAlcance = ({
  getSocket,
  reboteMs = ALCANCE_REBOTE_MS,
  temporizador = {
    set: (cb, ms) => window.setTimeout(cb, ms),
    clear: (id) => window.clearTimeout(id),
  },
} = {}) => {
  let ultimo = null
  let timer = null

  /* Reenviar es necesario: el servidor OLVIDA el alcance al cerrarse el
   * socket, asi que sin esto despues de cada reconexion volveria a mandar
   * la flota entera. */
  const enviarAhora = () => {
    const socket = getSocket?.()

    if (!ultimo || !socket || socket.readyState !== 1) return false

    try {
      socket.send(JSON.stringify({ tipo: "alcance", ...ultimo }))

      return true
    } catch (error) {
      avisarPedido("[telemetria] no se pudo enviar el alcance:", error, "warn")

      return false
    }
  }

  const programar = (caja) => {
    const normalizada = normalizarAlcance(caja)

    if (!normalizada) return

    ultimo = normalizada

    if (timer !== null) temporizador.clear(timer)

    timer = temporizador.set(() => {
      timer = null
      enviarAhora()
    }, reboteMs)
  }

  const cancelar = () => {
    if (timer === null) return

    temporizador.clear(timer)
    timer = null
  }

  return { programar, enviarAhora, cancelar, actual: () => ultimo }
}
