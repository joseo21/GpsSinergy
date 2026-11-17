import { normalizeReportText } from "./assetReportAssetUtils.js"
import { normalizeReportId } from "./assetReportColumnUtils.js"
import { formatTimestamp } from "./assetReportDateUtils.js"
import { buildReportRow } from "./assetReportRowBuilderUtils.js"
import {
  REPORT_BEHAVIOR_OPTION_IDS,
  isReportBehaviorOptionEnabled,
} from "../config/reportBehaviorOptions.js"
import {
  formatDistanceLabel,
  formatDurationLabel,
  formatSpeed,
  getCoordinateValue,
  haversineDistanceKm,
  isTimelineItemInsideRange,
  parseReportNumber,
} from "./assetReportValueUtils.js"

const ROUTE_TRIP_MOVING_SPEED_THRESHOLD = 3

const firstReportValue = (...values) => {
  return values.find((value) => {
    if (value === 0 || value === false) return true
    if (value === null || value === undefined) return false

    return String(value).trim() !== ""
  })
}

const firstReportText = (...values) => {
  const value = firstReportValue(...values)
  const text = String(value ?? "").trim()

  return text && text !== "-" ? text : ""
}

const formatReportTimeLabel = (timestamp) => {
  const formattedTimestamp = formatTimestamp(timestamp)

  return formattedTimestamp.includes(" ")
    ? formattedTimestamp.split(" ").at(-1) || formattedTimestamp
    : formattedTimestamp
}

const formatCountLabel = (count, singular, plural) => {
  const safeCount = Number.isFinite(Number(count)) ? Number(count) : 0

  return safeCount === 1 ? `1 ${singular}` : `${safeCount} ${plural}`
}

const getTimelineItemSpeed = (item = {}) => {
  const report = item.report || {}

  return parseReportNumber(
    firstReportValue(report.speed, report.velocidad, report.velocidad_kmh, report.speedLabel),
    0,
  )
}

const getTimelineItemPoint = (item = {}) => {
  const report = item.report || {}
  const lat = getCoordinateValue(firstReportValue(report.lat, report.latitude))
  const lng = getCoordinateValue(firstReportValue(report.lng, report.lon, report.longitude))

  if (lat === null || lng === null) return null

  return { lat, lng }
}

const formatTimelinePointLabel = (point) => {
  if (!point) return ""

  return `${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}`
}

const getTimelineItemLocation = (item = {}) => {
  const report = item.report || {}
  const location = firstReportText(
    report.address,
    report.direccion,
    report.lastPosition,
    report.locationLabel,
    report.locationName,
  )
  const point = getTimelineItemPoint(item)
  const pointLabel = formatTimelinePointLabel(point)

  if (location && pointLabel && !location.includes(pointLabel)) {
    return `${location} (${pointLabel})`
  }

  return location || pointLabel || "Sin direccion"
}

/*
 * LOS CUATRO ESTADOS DEL RESUMEN DE VIAJE, EN CUATRO FUNCIONES.
 *
 * Hasta el 21-10-2026 estos cuatro predicados salian de cuatro REGLAS
 * DE EVENTO --`movement`, `stops`, `idle` y `tripEnd`-- evaluadas por el
 * motor del navegador. Las reglas venian del catalogo con condiciones
 * fijas (velocidad > 3, velocidad == 0, ignicion y velocidad <= 3,
 * ignicion apagada y velocidad == 0), nadie las habia editado nunca
 * --`report_event_rules` tenia 0 filas-- y el motor se saco.
 *
 * Asi que no eran configuracion: eran estas cuatro constantes dando una
 * vuelta por un motor de reglas. Ahora estan escritas, con el mismo
 * valor y el mismo umbral que usa el servidor
 * (`IDLE_SPEED_THRESHOLD_KMH` = 3 en resumen_diario), que es lo que hace
 * que el itinerario y el informe de horas de motor cuenten el mismo
 * ralenti.
 */

const getTimelineItemIgnition = (item) => {
  const report = item.report || {}
  const valor = [report.ignition, report.ignicion, report.contacto].find(
    (v) => v !== undefined && v !== null && v !== "",
  )

  if (valor === undefined) return null
  if (typeof valor === "boolean") return valor

  const texto = normalizeReportText(String(valor))

  if (["true", "1", "on", "si", "encendido", "encendida"].includes(texto)) return true
  if (["false", "0", "off", "no", "apagado", "apagada"].includes(texto)) return false

  return null
}

const isMovingTimelineItem = ({ item }) => {
  if (getTimelineItemSpeed(item) > ROUTE_TRIP_MOVING_SPEED_THRESHOLD) return true

  const report = item.report || {}
  const normalizedStatus = normalizeReportText(
    firstReportText(report.estado, report.status, report.event, report.evento),
  )

  return normalizedStatus === "moving" || normalizedStatus.includes("mov")
}

/* Fin de viaje: motor apagado y quieto. Con la ignicion sin dato NO se
 * cierra el viaje -- "no se sabe si apago" no es "apago". */
const isTripEndTimelineItem = ({ item }) => {
  return getTimelineItemIgnition(item) === false && getTimelineItemSpeed(item) === 0
}

const isStopTimelineItem = ({ item }) => {
  return !isMovingTimelineItem({ item })
}

/* Ralenti: motor encendido y el vehiculo quieto. */
const isIdleTimelineItem = ({ item }) => {
  return (
    getTimelineItemIgnition(item) === true &&
    getTimelineItemSpeed(item) <= ROUTE_TRIP_MOVING_SPEED_THRESHOLD
  )
}

const countTimelineSessions = (items = [], predicate) => {
  let sessionCount = 0
  let isInsideSession = false

  items.forEach((item) => {
    const matches = predicate(item)

    if (matches && !isInsideSession) {
      sessionCount += 1
    }

    isInsideSession = matches
  })

  return sessionCount
}

const getTripDistanceKm = (items = []) => {
  let previousPoint = null
  let distanceKm = 0

  items.forEach((item) => {
    const point = getTimelineItemPoint(item)

    if (!point) return

    if (previousPoint) {
      distanceKm += haversineDistanceKm(previousPoint, point)
    }

    previousPoint = point
  })

  return distanceKm
}

const getTripMaxSpeed = (items = []) => {
  return Math.max(0, ...items.map(getTimelineItemSpeed))
}

const getTripMapPoints = (items = []) => {
  return items
    .map((item) => {
      const point = getTimelineItemPoint(item)

      if (!point) return null

      return {
        ...point,
        timestamp: item.timestamp.toISOString(),
        speed: getTimelineItemSpeed(item),
      }
    })
    .filter(Boolean)
}

const getTripStopSessionCount = ({ items }) => {
  return countTimelineSessions(items, (item) => {
    return isStopTimelineItem({ item })
  })
}

const getTripIdleSessionCount = ({ items }) => {
  return countTimelineSessions(items, (item) => {
    return isIdleTimelineItem({ item })
  })
}

const getTripEventSummary = ({ items, template }) => {
  const includeStopEvents = isReportBehaviorOptionEnabled(
    template,
    REPORT_BEHAVIOR_OPTION_IDS.routeTripIncludeStopEvents,
  )
  const includeIdleEvents = isReportBehaviorOptionEnabled(
    template,
    REPORT_BEHAVIOR_OPTION_IDS.routeTripIncludeIdleEvents,
  )
  const stopSessions = includeStopEvents
    ? getTripStopSessionCount({ items })
    : 0
  const idleSessions = includeIdleEvents ? getTripIdleSessionCount({ items }) : 0
  const events = []

  if (stopSessions > 0) {
    events.push(formatCountLabel(stopSessions, "detencion", "detenciones"))
  }

  if (idleSessions > 0) {
    events.push(formatCountLabel(idleSessions, "ralenti", "ralentis"))
  }

  return events.length ? events.join(" / ") : "Sin eventos"
}

const buildRouteHistoryTrips = ({
  reportTimeline,
  asset,
  dateFrom,
  dateTo,
}) => {
  const trips = []
  let activeTrip = null

  const pushActiveTrip = () => {
    if (activeTrip?.movingItems?.length) {
      trips.push(activeTrip)
    }

    activeTrip = null
  }

  reportTimeline
    .filter((item) => isTimelineItemInsideRange({ item, dateFrom, dateTo }))
    .forEach((item) => {
      const endsTrip = isTripEndTimelineItem({ item })

      if (endsTrip) {
        if (activeTrip) {
          activeTrip.items.push(item)
          pushActiveTrip()
        }

        return
      }

      const moving = isMovingTimelineItem({ item })

      if (moving) {
        if (!activeTrip) {
          activeTrip = {
            items: [],
            movingItems: [],
            startItem: item,
            lastMovingItem: item,
          }
        }

        activeTrip.items.push(item)
        activeTrip.movingItems.push(item)
        activeTrip.lastMovingItem = item

        return
      }

      if (!activeTrip) return

      activeTrip.items.push(item)
    })

  pushActiveTrip()

  return trips
}

const buildRouteHistoryTripReport = ({
  asset,
  trip,
  tripIndex,
  template,
}) => {
  const startItem = trip.startItem
  const endItem = trip.items.at(-1) || trip.lastMovingItem || startItem
  const startPoint = getTimelineItemPoint(startItem)
  const endPoint = getTimelineItemPoint(endItem)
  const distanceKm = getTripDistanceKm(trip.items)
  const distanceLabel = formatDistanceLabel(distanceKm)
  const maxSpeed = Math.round(getTripMaxSpeed(trip.items))
  const maxSpeedLabel = formatSpeed(maxSpeed)
  const stopSessions = isReportBehaviorOptionEnabled(
    template,
    REPORT_BEHAVIOR_OPTION_IDS.routeTripIncludeStopEvents,
  )
    ? getTripStopSessionCount({
        items: trip.items,
        asset,
      })
    : 0
  const origin = getTimelineItemLocation(startItem)
  const destination = getTimelineItemLocation(endItem)
  const durationLabel = formatDurationLabel(
    endItem.timestamp.getTime() - startItem.timestamp.getTime(),
  )

  return {
    ...startItem.report,
    id: `trip-${normalizeReportId(asset.id || asset.deviceId || asset.patente)}-${tripIndex + 1}`,
    timestamp: startItem.timestamp.toISOString(),
    reportedAt: startItem.timestamp.toISOString(),
    timeLabel: formatReportTimeLabel(startItem.timestamp),
    tripStart: formatReportTimeLabel(startItem.timestamp),
    tripEnd: formatReportTimeLabel(endItem.timestamp),
    tripDuration: durationLabel,
    tripOrigin: origin,
    tripDestination: destination,
    tripDistanceKm: distanceLabel,
    tripMaxSpeed: maxSpeedLabel,
    tripStops: formatCountLabel(stopSessions, "parada", "paradas"),
    tripEvents: getTripEventSummary({
      items: trip.items,
      asset,
      template,
    }),
    event: "Viaje",
    evento: "Viaje",
    duracion: durationLabel,
    duration: durationLabel,
    speed: maxSpeed,
    velocidad: maxSpeedLabel,
    speedLabel: maxSpeedLabel,
    accumulatedDistanceKm: distanceKm,
    accumulatedDistanceLabel: distanceLabel,
    address: origin === destination ? origin : `${origin} -> ${destination}`,
    direccion: origin === destination ? origin : `${origin} -> ${destination}`,
    estado: "moving",
    status: "moving",
    lat: startPoint?.lat ?? endPoint?.lat,
    lng: startPoint?.lng ?? endPoint?.lng,
    destinationLat: endPoint?.lat ?? startPoint?.lat,
    destinationLng: endPoint?.lng ?? startPoint?.lng,
  }
}

export const buildRouteHistoryTripRows = ({
  asset,
  reportTimeline,
  dateFrom,
  dateTo,
  reportColumns,
  companyNameById,
  template,
}) => {
  const trips = buildRouteHistoryTrips({
    reportTimeline,
    asset,
    dateFrom,
    dateTo,
    template,
  })

  return trips.map((trip, tripIndex) => {
    const tripReport = buildRouteHistoryTripReport({
      asset,
      trip,
      tripIndex,
      template,
    })
    const row = buildReportRow({
      asset,
      report: tripReport,
      rule: {
        id: "route-trip",
        label: "Viaje",
      },
      index: tripIndex,
      reportColumns,
      companyNameById,
      dateTo,
    })
    const tripValues = {
      tripStart: tripReport.tripStart,
      tripEnd: tripReport.tripEnd,
      tripDuration: tripReport.tripDuration,
      tripOrigin: tripReport.tripOrigin,
      tripDestination: tripReport.tripDestination,
      tripDistanceKm: tripReport.tripDistanceKm,
      tripMaxSpeed: tripReport.tripMaxSpeed,
      tripStops: tripReport.tripStops,
      tripEvents: tripReport.tripEvents,
    }

    return {
      ...row,
      event: "Viaje",
      evento: "Viaje",
      accumulatedDistanceKm: tripReport.accumulatedDistanceKm,
      accumulatedDistanceLabel: tripReport.accumulatedDistanceLabel,
      values: {
        ...row.values,
        ...tripValues,
      },
      itineraryRow: {
        ...row.itineraryRow,
        event: "Viaje",
        evento: "Viaje",
        speedLabel: tripReport.tripMaxSpeed,
        accumulatedDistanceKm: tripReport.accumulatedDistanceKm,
        accumulatedDistanceLabel: tripReport.tripDistanceKm,
        address: tripReport.address,
        direccion: tripReport.address,
        lat: tripReport.lat,
        lng: tripReport.lng,
      },
      routeTrip: {
        index: tripIndex + 1,
        startTimestamp: trip.startItem.timestamp.toISOString(),
        endTimestamp: (trip.items.at(-1) || trip.lastMovingItem).timestamp.toISOString(),
        startAddress: tripReport.tripOrigin,
        endAddress: tripReport.tripDestination,
        points: getTripMapPoints(trip.items),
        pointCount: trip.items.length,
        movingPoints: trip.movingItems.length,
        distanceKm: tripReport.accumulatedDistanceKm,
        distanceLabel: tripReport.tripDistanceKm,
        maxSpeedLabel: tripReport.tripMaxSpeed,
      },
    }
  })
}
