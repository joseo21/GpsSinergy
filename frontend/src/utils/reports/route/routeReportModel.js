/**
 * Informe de recorrido de un vehiculo.
 *
 * Todo lo que el PDF necesita, calculado de los puntos GPS y nada mas.
 * Aca no se dibuja: se cuenta. Asi la misma cuenta la puede mirar una
 * prueba sin levantar un canvas ni un jsPDF.
 *
 * La distancia es la suma de los tramos entre puntos consecutivos, o sea
 * una ESTIMACION por GPS: con un equipo que reporta cada dos minutos, una
 * curva cerrada se recorta en linea recta. El informe lo dice al pie en
 * vez de presentarla como una medicion exacta.
 */

import { diaDeChile } from "../../diaDeChile.js"
import { haversineDistanceMeters } from "../../activos/routeComparisonUtils.js"

/* Los cortes que pidio el cliente, en km/h. */
export const SPEED_RANGES = [
  { id: "detenido", label: "Detenido (menos de 3)", min: 0, max: 3 },
  { id: "3-30", label: "3 a 30", min: 3, max: 30 },
  { id: "30-60", label: "30 a 60", min: 30, max: 60 },
  { id: "60-90", label: "60 a 90", min: 60, max: 90 },
  { id: "90+", label: "90 o mas", min: 90, max: Infinity },
]


const numero = (valor, porDefecto = 0) => {
  const convertido = Number(valor)

  return Number.isFinite(convertido) ? convertido : porDefecto
}

const marcaDeTiempo = (punto) => {
  const crudo = punto?.timestamp || punto?.fecha || punto?.ts || punto?.date

  if (!crudo) return null

  const fecha = new Date(crudo)

  return Number.isNaN(fecha.getTime()) ? null : fecha
}

const coordenada = (punto) => {
  const lat = numero(punto?.lat ?? punto?.latitude, NaN)
  const lng = numero(punto?.lng ?? punto?.lon ?? punto?.longitude, NaN)

  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null
}

const velocidadDe = (punto) => Math.max(0, numero(punto?.speed ?? punto?.velocidad_kmh, 0))

/**
 * Los puntos utiles, ordenados y con lo que hace falta ya extraido.
 *
 * Un punto sin hora no se puede ubicar en la linea de tiempo y uno sin
 * coordenada no se puede dibujar: los dos se descartan aca y no en cada
 * cuenta, para que todas trabajen sobre lo mismo.
 */
export const normalizeRoutePoints = (points = []) => {
  return points
    .map((punto) => {
      const fecha = marcaDeTiempo(punto)
      const posicion = coordenada(punto)

      if (!fecha || !posicion) return null

      return {
        fecha,
        lat: posicion.lat,
        lng: posicion.lng,
        speed: velocidadDe(punto),
        crudo: punto,
      }
    })
    .filter(Boolean)
    .sort((uno, otro) => uno.fecha - otro.fecha)
}

const minutosEntre = (desde, hasta) => Math.max(0, (hasta - desde) / 60000)

/**
 * Cuanto tiempo paso en cada rango de velocidad.
 *
 * El tiempo de un tramo se le adjudica a la velocidad del punto de
 * LLEGADA, no al promedio: es lo que hace que un vehiculo detenido no
 * "acumule" minutos en un rango alto por haber venido rapido.
 *
 * Los saltos largos se recortan: si un equipo se quedo sin senal seis
 * horas, sumar esas seis horas al rango en que estaba lo convertiria en
 * el numero mas grande del informe y seria mentira.
 */
export const buildSpeedRanges = (puntos = [], { maxGapMinutes = 30 } = {}) => {
  const minutos = SPEED_RANGES.reduce((acumulado, rango) => {
    acumulado[rango.id] = 0

    return acumulado
  }, {})

  let descartados = 0

  puntos.forEach((punto, indice) => {
    if (!indice) return

    const anterior = puntos[indice - 1]
    const transcurrido = minutosEntre(anterior.fecha, punto.fecha)

    if (transcurrido > maxGapMinutes) {
      descartados += transcurrido

      return
    }

    const rango = SPEED_RANGES.find((item) => punto.speed >= item.min && punto.speed < item.max)

    if (rango) minutos[rango.id] += transcurrido
  })

  const total = Object.values(minutos).reduce((suma, valor) => suma + valor, 0)

  return {
    total,
    skippedMinutes: descartados,
    ranges: SPEED_RANGES.map((rango) => ({
      ...rango,
      minutes: minutos[rango.id],
      share: total ? minutos[rango.id] / total : 0,
    })),
  }
}

/*
 * LAS DETENCIONES YA NO SE CUENTAN ACA (30-10-2026). `buildStops` vivia en
 * este archivo y la usaban el itinerario y el informe de recorrido; la
 * definicion paso al servidor (`api/viajes.py`) y las dos pantallas la
 * piden a `/api/viajes`. Se saco para que no vuelva a usarse como una
 * segunda definicion: ver `utils/activos/viajesDelServidor.js`.
 */

/** La suma de los tramos, en metros. */
export const buildDistanceMeters = (puntos = []) => {
  return puntos.reduce((total, punto, indice) => {
    if (!indice) return total

    return total + haversineDistanceMeters(puntos[indice - 1], punto)
  }, 0)
}

/**
 * El punto mas rapido del recorrido.
 *
 * Se devuelve el punto entero y no solo el numero: el pie del informe
 * tiene que decir donde y cuando ocurrio, que es lo que convierte un
 * dato llamativo en uno verificable.
 */
export const findTopSpeedPoint = (puntos = []) => {
  return puntos.reduce((mejor, punto) => {
    return !mejor || punto.speed > mejor.speed ? punto : mejor
  }, null)
}

export const buildRouteReportMetrics = (puntos = [], { maxGapMinutes = 30 } = {}) => {
  const distancia = buildDistanceMeters(puntos)
  const rangos = buildSpeedRanges(puntos, { maxGapMinutes })
  const detenido = rangos.ranges.find((rango) => rango.id === "detenido")?.minutes || 0
  const enMarcha = rangos.total - detenido
  const masRapido = findTopSpeedPoint(puntos)

  // El promedio es sobre el tiempo EN MARCHA. Incluir las horas
  // detenido da un numero que no describe a nadie: ni como anda el
  // camion ni cuanto para.
  const promedio = enMarcha > 0 ? distancia / 1000 / (enMarcha / 60) : 0

  // Dias de Chile: en UTC, lo de despues de las 21:00 contaba otro dia.
  const dias = new Set(puntos.map((punto) => diaDeChile(punto.fecha)))

  return {
    points: puntos.length,
    distanceMeters: distancia,
    distanceKm: distancia / 1000,
    topSpeed: masRapido?.speed || 0,
    topSpeedPoint: masRapido,
    averageMovingSpeed: promedio,
    movingMinutes: enMarcha,
    stoppedMinutes: detenido,
    days: dias.size,
    distancePerDayKm: dias.size ? distancia / 1000 / dias.size : 0,
    firstAt: puntos[0]?.fecha || null,
    lastAt: puntos.at(-1)?.fecha || null,
  }
}
