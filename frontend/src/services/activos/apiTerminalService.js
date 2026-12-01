import { avisarPedido } from "../../utils/red/pedidoCortado.js"
import { pedirAutenticado } from "../auth/apiAuthAdapter.js"
import { mapearPosicion } from "../../data/apiTelemetryStream.js"

/**
 * Las ultimas lecturas guardadas de un equipo, para el terminal.
 *
 * POR QUE EXISTE: el terminal no pedia nada al abrirse. Su unica fuente
 * eran los pulsos del WebSocket, que solo se agregan mientras el modal
 * esta abierto, asi que la primera linea REAL llegaba con el proximo
 * paquete del vehiculo. Medido el 23-10-2026 sobre los 101 equipos
 * activos: 33 habian reportado en el ultimo minuto, 31 entre 5 y 60
 * minutos antes, 7 entre una hora y un dia, y 8 hacia mas de un dia. Para
 * casi la mitad de la flota, abrir el terminal era esperar minutos, horas
 * o para siempre.
 *
 * Y mientras esperaba NO estaba vacio: `createSimulatedHistory` fabricaba
 * las lineas --un «TCP connected», un reporte con `(GpsValid=True)`
 * escrito a mano y un «Tracker accepted command» de un comando que nadie
 * mando-- con la hora de AHORA. El terminal no parecia lento: parecia
 * estar mostrando datos, y los datos eran inventados.
 *
 * La traduccion es la MISMA `mapearPosicion` que usa el stream en vivo y
 * el historial: una segunda traduccion de los mismos campos se separa
 * sola, y lo que se rompe no se ve hasta que alguien mira la pantalla.
 */

/** Cuantas lecturas pide el terminal al abrirse. */
export const TERMINAL_LECTURAS = 50

const normalizarId = (valor) => String(valor ?? "").trim()

/**
 * Trae las ultimas lecturas y las deja con la forma de un pulso en vivo.
 *
 * Devuelve `{ lecturas, ultimoReporte, hayLectura }`. `hayLectura` en
 * false significa que el equipo NUNCA reporto, que no es lo mismo que no
 * tener nada en la ventana: es la diferencia entre un equipo recien dado
 * de alta y uno que dejo de hablar, y el terminal lo tiene que decir
 * distinto.
 *
 * Un fallo devuelve la lista vacia con el motivo: el terminal se tiene
 * que poder abrir igual y seguir en vivo.
 */
export const traerUltimasLecturas = async ({ activo, limite = TERMINAL_LECTURAS } = {}) => {
  const activoId = normalizarId(activo?.id)

  if (!activoId) return { lecturas: [], ultimoReporte: null, hayLectura: null, error: null }

  try {
    const respuesta =
      (await pedirAutenticado(`/api/assets/${activoId}/terminal?limite=${limite}`)) || {}
    const filas = Array.isArray(respuesta.lecturas) ? respuesta.lecturas : []

    return {
      // `online: true` igual que el historial: cada fila es un paquete
      // que el equipo efectivamente mando, asi que el estado lo deciden
      // la ignicion y el movimiento y no el reloj de ahora. Sin forzarlo,
      // todas las lineas saldrian «offline».
      lecturas: filas.map((fila) => {
        return mapearPosicion({ ...fila, imei: activo?.imei, patente: activo?.patente }, activoId, {
          online: true,
        })
      }),
      ultimoReporte: respuesta.ultimoReporte || null,
      hayLectura: respuesta.hayLectura === true,
      error: null,
    }
  } catch (e) {
    avisarPedido(`[terminal] ${activoId}: no se pudieron cargar las lecturas:`, e)

    return { lecturas: [], ultimoReporte: null, hayLectura: null, error: e }
  }
}
