/**
 * Calculo de itinerarios: resumen de un recorrido a partir de sus puntos.
 *
 * `buildItineraryResult` es una funcion pura sobre los puntos que reciba,
 * y hoy los recibe de `/api/history` via `apiHistoryService`. Se llamaba
 * `mockItineraryData.js` porque convivia con un generador que inventaba
 * recorridos: perfiles de ruta por activo, plantillas de trayecto y
 * `filterItineraryPoints`, que fabricaba posiciones, velocidades y
 * odometro para cualquier fecha. Eso se elimino. Un rango sin datos
 * ahora sale vacio, que es lo que corresponde.
 *
 * `useItineraryRoute` conserva `filterItineraryPoints` como parametro
 * inyectable, pero ya no se le pasa ninguna implementacion real: el
 * hueco existe para los tests, no para rellenar huecos de telemetria.
 */

import {
  STOP_MINUTES,
  buildStops,
  normalizeRoutePoints,
} from "../utils/reports/route/routeReportModel.js"
import { formatearFecha, formatearHora } from "./../utils/formatoHora.js"
import {
  acumuladoPorLectura,
  buildFuelUsageSeries,
  rendimientoAcumulado,
} from "../utils/reports/fuel/fuelConsumptionModel.js"

export const addDays = (dateString, amount) => {
  const date = new Date(`${dateString}T00:00:00`)
  date.setDate(date.getDate() + amount)
  return date.toISOString().slice(0, 10)
}

const formatDateLabel = (timestamp) => {
  if (!timestamp) return "-"

  const date = new Date(timestamp)

  // Pasa de "28-09-26" a "28-09-2026": el año completo no se confunde
  // con un dia y sale del formateador unico, con la zona de Chile fija.
  return formatearFecha(date)
}

const formatTimeLabel = (timestamp) => {
  if (!timestamp) return "-"

  const date = new Date(timestamp)

  return formatearHora(date)
}

const formatMinutes = (minutes) => {
  if (!Number.isFinite(minutes) || minutes <= 0) return "0 min"

  // Se redondea el total ANTES de partirlo. Redondeando el resto por
  // separado, 5819.78 min daba "96 h 60 min": el resto sube a 60 pero
  // la hora ya estaba calculada con Math.floor.
  const total = Math.round(minutes)
  const hours = Math.floor(total / 60)
  const mins = total % 60

  if (!hours) return `${mins} min`
  if (!mins) return `${hours} h`

  return `${hours} h ${mins} min`
}

const haversineDistanceKm = (pointA, pointB) => {
  if (!pointA || !pointB) return 0

  const earthRadiusKm = 6371
  const toRad = (value) => (value * Math.PI) / 180

  const dLat = toRad(pointB.lat - pointA.lat)
  const dLng = toRad(pointB.lng - pointA.lng)

  const lat1 = toRad(pointA.lat)
  const lat2 = toRad(pointB.lat)

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2)

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))

  return earthRadiusKm * c
}

/**
 * Una lectura por marca de tiempo.
 *
 * El equipo puede reenviar el mismo paquete -- reintento, buffer que se
 * vacia dos veces -- y esa fila repetida no agrega recorrido pero si
 * infla el conteo de puntos y aparece dos veces en el CSV con la misma
 * hora. Se queda la primera: son el mismo reporte.
 */
const sinRepetidos = (puntos = []) => {
  const vistas = new Set()

  return puntos.filter((punto) => {
    const marca = new Date(punto?.timestamp || "").getTime()

    if (Number.isNaN(marca)) return true
    if (vistas.has(marca)) return false

    vistas.add(marca)

    return true
  })
}

/* La distancia del periodo, para poder juzgar el rendimiento antes de
 * armar las filas. Es la misma suma que se acumula despues. */
const distanciaEstimadaKm = (puntos = []) => {
  let total = 0

  for (let indice = 1; indice < puntos.length; indice += 1) {
    total += haversineDistanceKm(puntos[indice - 1], puntos[indice])
  }

  return total
}

export const buildItineraryResult = ({ asset, points }) => {
  const sortedPoints = sinRepetidos(
    [...points].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp)),
  )

  let accumulatedDistanceKm = 0
  let movingMinutes = 0
  let stoppedMinutes = 0

  /*
   * Lo consumido desde el inicio del periodo, fila por fila. La columna
   * mostraba el contador de fabrica del vehiculo -- 803,2 L en la
   * primera fila y en todas -- que no dice nada del viaje y ademas
   * repetia la columna cruda de al lado.
   *
   * La fuente la elige el modelo una sola vez para todo el recorrido: si
   * cada fila eligiera por su cuenta, el acumulado saltaria al cambiar
   * de contador a mitad de tabla.
   */
  /*
   * EL KILOMETRAJE, DE LA MEJOR FUENTE QUE TENGA EL EQUIPO.
   *
   * Es una sola columna para todos; lo que cambia es de donde sale el
   * numero. Con CAN se usa el odometro del vehiculo, que mide las ruedas;
   * sin CAN se suman los saltos entre coordenadas, que es lo unico que
   * hay. Sobre el mismo tramo los dos dan casi lo mismo -- 157,90 km el
   * CAN contra 156,10 por GPS -- pero el GPS pierde recorrido en cada
   * curva que queda entre dos reportes, y esa diferencia crece con el
   * intervalo.
   *
   * El odometro CAN es un contador acumulado en metros, asi que lo del
   * periodo es la diferencia contra la primera lectura -- y con la misma
   * tolerancia a reinicios que el consumo, por la misma razon.
   */
  const odometroCan = acumuladoPorLectura(
    sortedPoints.map((punto) => {
      const valor = punto?.["io:can_total_mileage"] ?? punto?.ioExtra?.can_total_mileage

      return valor === null || valor === undefined || valor === "" ? null : Number(valor)
    }),
  )
  const hayOdometroCan = odometroCan.some((valor) => Number.isFinite(valor))

  const combustible = buildFuelUsageSeries(sortedPoints, {
    km: hayOdometroCan ? (odometroCan.at(-1) ?? 0) / 1000 : distanciaEstimadaKm(sortedPoints),
    assetType: asset?.assetType || asset?.tipo || "",
  })

  const rows = sortedPoints.map((point, index) => {
    const previousPoint = sortedPoints[index - 1]
    const nextPoint = sortedPoints[index + 1]

    if (previousPoint) {
      accumulatedDistanceKm += haversineDistanceKm(previousPoint, point)
    }

    // El CAN gana cuando esta: mide las ruedas, no la linea entre dos
    // reportes. Viene en metros.
    const kmDeLaFila = hayOdometroCan ? (odometroCan[index] ?? 0) / 1000 : accumulatedDistanceKm

    if (nextPoint) {
      const currentTime = new Date(point.timestamp).getTime()
      const nextTime = new Date(nextPoint.timestamp).getTime()
      const diffMinutes = Math.max(0, (nextTime - currentTime) / 60000)

      if (point.speed > 0 || nextPoint.speed > 0) {
        movingMinutes += diffMinutes
      } else {
        stoppedMinutes += diffMinutes
      }
    }

    return {
      ...point,
      index: index + 1,
      dateLabel: formatDateLabel(point.timestamp),
      timeLabel: formatTimeLabel(point.timestamp),
      speedLabel: `${point.speed} km/h`,
      accumulatedDistanceKm: kmDeLaFila,
      accumulatedDistanceLabel: `${kmDeLaFila.toFixed(1)} km`,
      // Distancia por GPS, que se conserva aunque mande el CAN: es con la
      // que se puede contrastar si el odometro del vehiculo miente.
      gpsDistanceKm: accumulatedDistanceKm,
      status: point.speed > 0 ? "moving" : "stopped",
      // Litros gastados desde el primer punto del periodo hasta este.
      fuelUsedPeriodL: combustible.valores[index],
      // Rendimiento acumulado, null hasta que haya recorrido suficiente.
      fuelEfficiencyKmL: rendimientoAcumulado(accumulatedDistanceKm, combustible.valores[index]),
    }
  })

  /* Lo que recorrio en el periodo, de la fuente que haya. */
  const distanciaDelPeriodo = rows.length ? rows.at(-1).accumulatedDistanceKm : 0

  const movingPoints = rows.filter((point) => point.speed > 0)

  /*
   * UNA PARADA NO ES UNA FILA EN CERO.
   *
   * Contar las filas con velocidad cero daba "17 paradas" en un viaje con
   * una sola detencion real: cada lectura aislada en cero entre dos a 100
   * km/h -- un semaforo, un rebote del GPS, un reporte justo al frenar --
   * sumaba una parada.
   *
   * Se usa `buildStops`, la MISMA del informe de recorrido: una parada es
   * una secuencia de lecturas detenidas de 10 minutos o mas. Compartir la
   * funcion es lo unico que garantiza que los dos informes digan el mismo
   * numero.
   */
  const stops = buildStops(normalizeRoutePoints(rows))
  const averageSpeed = movingPoints.length
    ? movingPoints.reduce((sum, point) => sum + point.speed, 0) / movingPoints.length
    : 0

  const firstPoint = rows[0] || null
  const lastPoint = rows[rows.length - 1] || null

  return {
    id: `route-${asset?.id || "unknown"}`,
    asset,
    rows,
    points: rows,
    routeLine: rows.map((point) => [point.lat, point.lng]),
    summary: {
      distanceKm: distanciaDelPeriodo,
      distanceLabel: `${distanciaDelPeriodo.toFixed(1)} km`,
      // De donde salio el kilometraje. El informe lo dice, igual que con
      // el consumo: dos fuentes para el mismo dato sin decir cual se uso
      // obliga a confiar.
      distanceSource: hayOdometroCan ? "can" : "gps",
      distanceSourceLabel: hayOdometroCan
        ? "odómetro del vehículo (CAN)"
        : "suma de coordenadas GPS",
      gpsDistanceKm: accumulatedDistanceKm,
      movingMinutes,
      movingLabel: formatMinutes(movingMinutes),
      stoppedMinutes,
      stoppedLabel: formatMinutes(stoppedMinutes),
      averageSpeed,
      averageSpeedLabel: `${averageSpeed.toFixed(0)} km/h`,
      stops,
      stopsCount: stops.length,
      stopsMinMinutes: STOP_MINUTES,
      fuel: combustible.consumo,
      // El rendimiento del periodo completo, con el mismo criterio.
      fuelEfficiencyKmL: rendimientoAcumulado(
        accumulatedDistanceKm,
        combustible.consumo.measurable ? combustible.consumo.liters : null,
      ),
      pointsCount: rows.length,
      firstReport: firstPoint?.timeLabel || "-",
      lastReport: lastPoint?.timeLabel || "-",
      startAddress: firstPoint?.address || "-",
      endAddress: lastPoint?.address || "-",
    },
  }
}
