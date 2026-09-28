/**
 * "Como llegar a una geocerca": el pedazo que habla con la red.
 *
 * La cuenta vive en `utils/activos/rutaAGeocerca.js` y no sabe de fetch; esto
 * es lo contrario: no calcula nada, solo decide a QUE punto rutear y traduce
 * cada falla al mensaje que va a leer una persona.
 *
 * Todo sale por `/api/rutas`, el proxy de la plataforma. Ningun navegador le
 * habla a OSRM directo.
 *
 * El orden de las consultas no es casual:
 *
 *   1. se ancla el VEHICULO a una calle, con 60 m de tolerancia. Si el
 *      vehiculo esta en medio de un campo no hay ruta posible y conviene
 *      decirlo antes de gastar una consulta por cada candidato;
 *   2. se prueban los puntos de ENTRADA de la geocerca, del mas cercano al
 *      vehiculo en adelante, hasta que uno caiga sobre una calle;
 *   3. recien con los dos extremos anclados se pide la ruta.
 *
 * El centro geometrico se prueba ULTIMO y solo si ningun borde sirvio: el
 * centro de una bodega cae en medio de la nave, donde no llega ninguna calle.
 */

import { calculateOsrmRoute, snapOsrmPointToRoad } from "./osrmRouteService.js"
import {
  MAX_METROS_A_CALLE,
  MAX_METROS_A_ENTRADA,
  MENSAJES,
  MOTIVOS,
  candidatosDeDestino,
  destinosAProbar,
  posicionDelVehiculo,
} from "../../utils/activos/rutaAGeocerca.js"

/**
 * Un error con motivo, para que la pantalla no tenga que adivinar por el
 * texto que fue lo que fallo.
 */
export const errorDeRuta = (motivo) => {
  const error = new Error(MENSAJES[motivo] || MENSAJES[MOTIVOS.SIN_RUTA])

  error.motivo = motivo

  return error
}

/* Un aborto no es una falla de la ruta: es el usuario eligiendo otra cosa. */
const fueAbortado = (error) => error?.name === "AbortError"

export const calcularRutaAGeocerca = async ({ activo, geocerca, signal } = {}) => {
  const vehiculo = posicionDelVehiculo(activo || {})

  if (!vehiculo) throw errorDeRuta(MOTIVOS.SIN_POSICION)
  if (!geocerca) throw errorDeRuta(MOTIVOS.SIN_GEOCERCAS)

  let origen

  try {
    origen = await snapOsrmPointToRoad({
      point: { lat: vehiculo.lat, lng: vehiculo.lng },
      radiusMeters: MAX_METROS_A_CALLE,
      signal,
    })
  } catch (error) {
    if (fueAbortado(error)) throw error

    throw errorDeRuta(MOTIVOS.VEHICULO_LEJOS)
  }

  const candidatos = destinosAProbar(candidatosDeDestino(geocerca, vehiculo))

  if (!candidatos.length) throw errorDeRuta(MOTIVOS.SIN_RUTA)

  let destino = null

  for (const candidato of candidatos) {
    try {
      destino = await snapOsrmPointToRoad({
        point: candidato,
        radiusMeters: MAX_METROS_A_ENTRADA,
        signal,
      })
      break
    } catch (error) {
      if (fueAbortado(error)) throw error
      // Este punto de la geocerca no da a ninguna calle: se prueba el siguiente.
    }
  }

  if (!destino) throw errorDeRuta(MOTIVOS.SIN_RUTA)

  let ruta

  try {
    ruta = await calculateOsrmRoute({
      points: [
        { lat: origen.lat, lng: origen.lng },
        { lat: destino.lat, lng: destino.lng },
      ],
      // Los dos extremos YA estan sobre una calle: volver a acotar el radio
      // solo agrega una forma de fallar.
      snapRadiusMeters: null,
      signal,
    })
  } catch (error) {
    if (fueAbortado(error)) throw error

    throw errorDeRuta(MOTIVOS.SIN_RUTA)
  }

  return {
    ...ruta,
    /*
     * `origen` es el vehiculo anclado a la calle, no la posicion cruda: es
     * donde empieza la linea dibujada. La posicion real va aparte para que el
     * dibujo pueda unir el icono con la calle.
     */
    origen: { lat: origen.lat, lng: origen.lng },
    posicionDelVehiculo: vehiculo,
    destino: { lat: destino.lat, lng: destino.lng, nombre: destino.name || "" },
    metrosDelDestinoALaCalle: destino.distanceMeters,
  }
}
