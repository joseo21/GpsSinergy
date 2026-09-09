import { computed, ref, unref } from "vue"

import { readJsonStorage, writeJsonStorage } from "../../../services/storage/browserStorage.js"
import { TOLERANCIA_RUTA_POR_DEFECTO } from "../map/geofences/geofenceCreation.js"

/**
 * Rutas esperadas: el PLAN. Que paradas, en que orden, con que vehiculo.
 *
 * El CORREDOR -- por donde debe ir -- ya no vive aca: es una geocerca de
 * ruta, guardada en el servidor, con permisos y auditoria. Una ruta
 * esperada la referencia por `geofenceId` y aporta lo unico que la
 * geocerca no sabe: el orden de las paradas, a que vehiculo aplica y
 * contra que recorrido real se compara.
 *
 * Antes cada una tenia su propia geometria y su propio trazado por
 * calles, de modo que dibujar un camino se hacia en dos lugares
 * distintos de la aplicacion y nadie sabia cual usar.
 *
 * Las rutas anteriores a este cambio no tienen `geofenceId` y siguen
 * funcionando con su geometria propia: se marcan como heredadas en vez
 * de romperlas.
 *
 * Sigue en localStorage porque no hay endpoint para el plan. Lo que si
 * se corrigio es que ahora guarda `companyId`: antes la lista era una
 * sola para todas las empresas del navegador.
 */

const ROUTE_PLAN_STORAGE_KEY = "activos.planned-routes.v1"

/**
 * El mismo valor que usa una geocerca de ruta. Antes eran dos: 300 m
 * aca y 100 m alla, para la misma idea y sin nada que explicara la
 * diferencia.
 */
const DEFAULT_TOLERANCE_METERS = TOLERANCIA_RUTA_POR_DEFECTO
const ROUTE_POINT_SAMPLE_LIMIT = 8
const ROUTE_GEOMETRY_POINT_LIMIT = 900
const DEFAULT_ROUTE_CENTER = {
  lat: -33.4489,
  lng: -70.6693,
}
const EMPTY_ROUTE_STOP_OFFSET = 0.004

const createId = (prefix) => {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

const hasValidCoordinates = (point) => {
  return Number.isFinite(Number(point?.lat)) && Number.isFinite(Number(point?.lng))
}

const normalizeRouteStop = (stop = {}, index = 0) => {
  return {
    id: stop.id || createId(`stop-${index + 1}`),
    name: String(stop.name || stop.address || `Parada ${index + 1}`).trim(),
    lat: Number(stop.lat),
    lng: Number(stop.lng),
  }
}

const normalizeActualPoint = (point = {}) => {
  return {
    ...point,
    lat: Number(point.lat),
    lng: Number(point.lng),
  }
}

const normalizeFiniteNumber = (value, fallback = 0) => {
  const numberValue = Number(value)

  return Number.isFinite(numberValue) ? numberValue : fallback
}

const getRouteSeedPoint = (point) => {
  if (!hasValidCoordinates(point)) return DEFAULT_ROUTE_CENTER

  return {
    lat: Number(point.lat),
    lng: Number(point.lng),
  }
}

const firstText = (...values) => {
  return values.map((value) => String(value ?? "").trim()).find((value) => value && value !== "-")
}

const getAssetId = (asset) => {
  if (asset && typeof asset !== "object") {
    return String(asset).trim()
  }

  return firstText(asset?.id, asset?.activoId, asset?.deviceId, asset?.patente)
}

const getAssetLabel = (asset) => {
  if (!asset || typeof asset !== "object") return ""

  const name = firstText(asset.displayName, asset.nombrePantalla, asset.name, asset.deviceId)
  const plate = firstText(asset.patente, asset.plate, asset.licensePlate)

  if (!name) return plate || ""
  if (!plate || name.toLowerCase().includes(plate.toLowerCase())) return name

  return `${name} - ${plate}`
}

export const normalizePlannedRoute = (route = {}, index = 0) => {
  const stops = Array.isArray(route.stops) ? route.stops : []
  const actualPoints = Array.isArray(route.actualPoints) ? route.actualPoints : []
  const routePoints = Array.isArray(route.routePoints) ? route.routePoints : []
  const toleranceMeters = Number(route.toleranceMeters)
  const assetId = firstText(route.assetId, route.routeAssetId, getAssetId(route.asset))

  return {
    id: route.id || createId(`planned-route-${index + 1}`),
    name: String(route.name || `Ruta esperada ${index + 1}`).trim(),
    // Sin empresa, la misma lista aparecia en todas: son datos de una
    // empresa, no del navegador.
    companyId: String(route.companyId || "").trim(),
    // Corredor tomado de una geocerca de ruta. Vacio = ruta heredada,
    // con geometria propia.
    geofenceId: String(route.geofenceId || "").trim(),
    corridorLabel: String(route.corridorLabel || "Corredor operativo").trim(),
    toleranceMeters: Number.isFinite(toleranceMeters) ? toleranceMeters : DEFAULT_TOLERANCE_METERS,
    assetId,
    assetLabel: firstText(route.assetLabel, route.routeAssetLabel, getAssetLabel(route.asset)),
    stops: stops.map(normalizeRouteStop).filter(hasValidCoordinates),
    routePoints: routePoints.map(normalizeActualPoint).filter(hasValidCoordinates),
    routingStopsSignature: String(route.routingStopsSignature || ""),
    routingProvider: String(route.routingProvider || ""),
    routingDistanceMeters: normalizeFiniteNumber(route.routingDistanceMeters),
    routingDurationSeconds: normalizeFiniteNumber(route.routingDurationSeconds),
    actualPoints: actualPoints.map(normalizeActualPoint).filter(hasValidCoordinates),
  }
}

export const normalizePlannedRoutes = (routes = []) => {
  return routes.map(normalizePlannedRoute).filter((route) => route.name && route.stops.length >= 2)
}

export const clonePlannedRoutes = (routes = []) => {
  return normalizePlannedRoutes(routes).map((route) => ({
    ...route,
    stops: route.stops.map((stop) => ({ ...stop })),
    routePoints: route.routePoints.map((point) => ({ ...point })),
    actualPoints: route.actualPoints.map((point) => ({ ...point })),
  }))
}

export const createEmptyPlannedRoute = ({
  centerPoint = null,
  asset = null,
  assetId = "",
  assetLabel = "",
  companyId = "",
  geofenceId = "",
} = {}) => {
  const origin = getRouteSeedPoint(centerPoint)
  const destination = {
    lat: Number((origin.lat + EMPTY_ROUTE_STOP_OFFSET).toFixed(6)),
    lng: Number((origin.lng + EMPTY_ROUTE_STOP_OFFSET).toFixed(6)),
  }

  return {
    id: createId("planned-route"),
    name: "Nueva ruta esperada",
    companyId: String(companyId || "").trim(),
    geofenceId: String(geofenceId || "").trim(),
    corridorLabel: "Corredor operativo",
    toleranceMeters: DEFAULT_TOLERANCE_METERS,
    assetId: firstText(assetId, getAssetId(asset)),
    assetLabel: firstText(assetLabel, getAssetLabel(asset)),
    stops: [
      { id: createId("stop"), name: "Origen", lat: origin.lat, lng: origin.lng },
      { id: createId("stop"), name: "Destino", lat: destination.lat, lng: destination.lng },
    ],
    routePoints: [],
    routingStopsSignature: "",
    routingProvider: "",
    routingDistanceMeters: 0,
    routingDurationSeconds: 0,
    actualPoints: [],
  }
}

const sampleRoutePoints = (points = [], limit = ROUTE_POINT_SAMPLE_LIMIT) => {
  const validPoints = points.filter(hasValidCoordinates)

  if (validPoints.length <= limit) return validPoints

  const lastIndex = validPoints.length - 1
  const step = lastIndex / (limit - 1)

  return Array.from({ length: limit }, (_, index) => {
    return validPoints[Math.round(index * step)]
  })
}

const buildRoutePointsSignature = (points = []) => {
  return points
    .filter(hasValidCoordinates)
    .map((point) => {
      return `${Number(point.lat).toFixed(6)}:${Number(point.lng).toFixed(6)}`
    })
    .join("|")
}

export const createPlannedRouteFromPoints = ({
  points = [],
  name = "Ruta desde itinerario",
  corridorLabel = "Recorrido capturado",
  toleranceMeters = DEFAULT_TOLERANCE_METERS,
  includeRoutePoints = false,
  asset = null,
  assetId = "",
  assetLabel = "",
} = {}) => {
  const sampledPoints = sampleRoutePoints(points)
  const routePoints = includeRoutePoints
    ? sampleRoutePoints(points, ROUTE_GEOMETRY_POINT_LIMIT).map((point) => ({
        lat: Number(point.lat),
        lng: Number(point.lng),
      }))
    : []

  return {
    id: createId("planned-route"),
    name,
    corridorLabel,
    toleranceMeters,
    assetId: firstText(assetId, getAssetId(asset)),
    assetLabel: firstText(assetLabel, getAssetLabel(asset)),
    stops: sampledPoints.map((point, index) => ({
      id: createId("stop"),
      name: point.name || point.address || point.direccion || `Punto ${index + 1}`,
      lat: Number(point.lat),
      lng: Number(point.lng),
    })),
    routePoints,
    routingStopsSignature: includeRoutePoints ? buildRoutePointsSignature(sampledPoints) : "",
    routingProvider: includeRoutePoints ? "captured" : "",
    routingDistanceMeters: 0,
    routingDurationSeconds: 0,
    actualPoints: [],
  }
}

/**
 * Todas las rutas guardadas, de todas las empresas. La vista siempre
 * trabaja con `plannedRoutes`, que ya viene filtrado.
 */
const todasLasRutas = ref(normalizePlannedRoutes(readJsonStorage(ROUTE_PLAN_STORAGE_KEY, [])))

const mismaEmpresa = (ruta, companyId) => {
  // Una ruta guardada antes de que existiera el campo no tiene empresa:
  // se muestra en la activa en vez de desaparecer.
  return !ruta.companyId || ruta.companyId === companyId
}

export const usePlannedRouteCatalog = ({ companyId = "" } = {}) => {
  const empresaActiva = computed(() => String(unref(companyId) || ""))

  const plannedRoutes = computed(() => {
    if (!empresaActiva.value) return todasLasRutas.value

    return todasLasRutas.value.filter((ruta) => mismaEmpresa(ruta, empresaActiva.value))
  })

  /**
   * Guarda la lista de la empresa activa sin tocar la de las demas.
   *
   * Una lista vacia se guarda vacia. Antes se reemplazaba por tres rutas
   * de ejemplo de Santiago, asi que borrarlas todas las resucitaba y no
   * habia forma de quedarse sin ninguna.
   */
  const savePlannedRoutes = (routes = []) => {
    const deLaEmpresa = normalizePlannedRoutes(routes).map((ruta) => ({
      ...ruta,
      companyId: ruta.companyId || empresaActiva.value,
    }))

    const deOtrasEmpresas = empresaActiva.value
      ? todasLasRutas.value.filter((ruta) => !mismaEmpresa(ruta, empresaActiva.value))
      : []

    todasLasRutas.value = [...deOtrasEmpresas, ...deLaEmpresa]

    writeJsonStorage(ROUTE_PLAN_STORAGE_KEY, todasLasRutas.value)
  }

  const resetPlannedRoutes = () => {
    savePlannedRoutes([])
  }

  return {
    plannedRoutes,
    savePlannedRoutes,
    resetPlannedRoutes,
  }
}
