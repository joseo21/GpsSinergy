import { isPointInsideGeofence } from "./geofenceMembershipUtils.js"
import { analizarRecorrido } from "./routeGeofenceUtils.js"

/**
 * Eventos de geocerca calculados sobre posiciones reales.
 *
 * El panel de historial de geocercas existia completo -- controles,
 * tabla, orden, paginacion, rangos de fecha -- y no estaba conectado a
 * nada: su unica fuente era `buildMockGeofenceHistory`, que inventaba
 * seis eventos con vehiculos al azar y una fecha fija de mayo. Aca se
 * calculan de verdad, a partir del historial de posiciones que devuelve
 * /api/history.
 *
 * Lo que se detecta depende del tipo de geocerca:
 *
 *   - circulo y poligono: entradas y salidas, con el tiempo que estuvo
 *     adentro.
 *   - ruta: ademas de entrar y salir del corredor, los tramos de desvio
 *     que produce `analizarRecorrido`, con cuanto se alejo.
 *
 * No hay eventos de geocerca en el servidor: la tabla `geofence_events`
 * esta declarada en el esquema pero nadie la escribe. Mientras eso siga
 * asi, esto se calcula en el navegador sobre el historial pedido, que es
 * honesto -- se ve lo que paso en el rango consultado -- pero no
 * reemplaza a una evaluacion continua del lado del servidor.
 */

const MS_POR_MINUTO = 60000

const textoDeDuracion = (minutos) => {
  const total = Math.max(0, Math.round(Number(minutos) || 0))

  if (!total) return "0 min"

  const horas = Math.floor(total / 60)
  const resto = total % 60

  if (!horas) return `${resto} min`
  if (!resto) return `${horas} h`

  return `${horas} h ${resto} min`
}

const minutosEntre = (desde, hasta) => {
  const a = new Date(desde || "").getTime()
  const b = new Date(hasta || "").getTime()

  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0

  return Math.max(0, (b - a) / MS_POR_MINUTO)
}

const datosDelActivo = (activo = {}) => ({
  patent: activo.patente || activo.patent || "",
  vehicle: activo.vehiculo || activo.name || activo.nombrePantalla || activo.patente || "",
  driver: activo.conductor || "Sin conductor",
})

const velocidadDe = (punto = {}) => {
  // Sin velocidad en el punto no se informa 0: cero significa detenido y
  // eso es una afirmacion sobre el vehiculo, no sobre el dato que falta.
  const crudo = punto.speed ?? punto.velocidad_kmh

  if (crudo === null || crudo === undefined || crudo === "") return null

  const valor = Number(crudo)

  return Number.isFinite(valor) ? Math.round(valor) : null
}

const puntoValido = (punto) => {
  return Number.isFinite(Number(punto?.lat)) && Number.isFinite(Number(punto?.lng))
}

/**
 * Entradas y salidas de un circulo o un poligono.
 *
 * Se emite un evento solo en el cambio de estado, no en cada posicion.
 * La salida lleva el tiempo que el vehiculo estuvo adentro, que es el
 * dato por el que se abre este panel: cuanto estuvo en la planta, no
 * cuantos reportes mando mientras estaba.
 */
const eventosDeArea = ({ geocerca, activo, puntos }) => {
  const eventos = []
  const base = datosDelActivo(activo)

  let dentro = false
  let desde = null

  puntos.forEach((punto, indice) => {
    const ahoraDentro = isPointInsideGeofence(punto, geocerca)

    if (ahoraDentro === dentro) return

    if (ahoraDentro) {
      desde = punto.timestamp
      eventos.push({
        ...base,
        id: `${geocerca.id}-${activo.id}-entrada-${indice}`,
        geofenceId: geocerca.id,
        assetId: activo.id,
        eventType: "entry",
        eventLabel: "Entrada",
        date: punto.timestamp,
        speed: velocidadDe(punto),
        duration: "",
        address: geocerca.name,
        detail: `Entro a ${geocerca.name}.`,
      })
    } else {
      const minutos = minutosEntre(desde, punto.timestamp)

      eventos.push({
        ...base,
        id: `${geocerca.id}-${activo.id}-salida-${indice}`,
        geofenceId: geocerca.id,
        assetId: activo.id,
        eventType: "exit",
        eventLabel: "Salida",
        date: punto.timestamp,
        speed: velocidadDe(punto),
        duration: textoDeDuracion(minutos),
        address: geocerca.name,
        detail: `Salio de ${geocerca.name} tras ${textoDeDuracion(minutos)}.`,
      })
    }

    dentro = ahoraDentro
  })

  return eventos
}

/**
 * Para una ruta importa el corredor y los desvios.
 *
 * Un desvio se informa como UN evento por episodio, no uno por posicion
 * fuera: quien mira el panel vio una salida del camino, no cuarenta y
 * siete reportes.
 */
const eventosDeRuta = ({ geocerca, activo, puntos }) => {
  const { puntos: anotados, tramosDesvio } = analizarRecorrido({ geocerca, puntos })

  if (!anotados.length) return []

  const base = datosDelActivo(activo)

  return tramosDesvio.map((tramo, indice) => {
    const salida = anotados[tramo.entradaIndice]
    const alejamiento = Math.round(tramo.maxDistanciaMetros)

    return {
      ...base,
      id: `${geocerca.id}-${activo.id}-desvio-${indice}`,
      geofenceId: geocerca.id,
      assetId: activo.id,
      eventType: "deviation",
      eventLabel: "Desvio",
      date: tramo.desde,
      speed: velocidadDe(salida),
      duration: textoDeDuracion(tramo.minutos),
      address: geocerca.name,
      detail:
        `Se alejo hasta ${alejamiento} m del corredor de ${geocerca.name} ` +
        `durante ${textoDeDuracion(tramo.minutos)}.`,
    }
  })
}

/**
 * Eventos de una geocerca para un activo, en el orden en que ocurrieron.
 *
 * `puntos` son posiciones ordenadas por tiempo, tal como las entrega
 * apiHistoryService.
 */
export const construirEventosDeGeocerca = ({ geocerca = null, activo = {}, puntos = [] } = {}) => {
  if (!geocerca?.type) return []

  const validos = (puntos || []).filter(puntoValido)

  if (validos.length < 2) return []

  if (geocerca.type === "route") {
    return eventosDeRuta({ geocerca, activo, puntos: validos })
  }

  return eventosDeArea({ geocerca, activo, puntos: validos })
}

/** Junta los eventos de varios activos y los ordena del mas nuevo al mas viejo. */
export const construirHistorialDeGeocerca = ({ geocerca = null, recorridos = [] } = {}) => {
  return recorridos
    .flatMap(({ activo, puntos }) => {
      return construirEventosDeGeocerca({ geocerca, activo, puntos })
    })
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
}
