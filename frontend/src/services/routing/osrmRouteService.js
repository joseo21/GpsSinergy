/*
 * EL PROXY DE LA API, no OSRM directo.
 *
 * Antes esto apuntaba a `https://router.project-osrm.org`, el servidor de
 * demostracion del proyecto OSRM, y le pegaba desde el NAVEGADOR de cada
 * usuario. Es un servicio de cortesia sin SLA cuyo exceso se castiga
 * bloqueando la IP, y al salir del navegador no habia ningun control de
 * ritmo de nuestro lado: cada cliente consultaba por su cuenta.
 *
 * Ahora va por `/api/rutas`, que reenvia con el ritmo de la plataforma y el
 * mismo candado de Redis que la geocodificacion. Tres consecuencias:
 *
 *   - el limite es de la plataforma y no de cada navegador;
 *   - la URL del servidor de rutas deja de viajar en el bundle, asi que
 *     cambiarla al propio no necesita reconstruir el frontend;
 *   - las rutas exigen sesion, como el resto de `/api`.
 *
 * La respuesta es la de OSRM tal cual, asi que lo que sigue no cambia.
 */
const DEFAULT_OSRM_BASE_URL = "/api/rutas"
const DEFAULT_PROFILE = "driving"
const DEFAULT_SNAP_RADIUS_METERS = 80
const MAX_ROUTE_GEOMETRY_POINTS = 900

const getOsrmBaseUrl = () => {
  const base = String(import.meta.env?.VITE_OSRM_BASE_URL || DEFAULT_OSRM_BASE_URL)

  return base.replace(/\/+$/, "")
}

/*
 * `new URL` necesita una base cuando la ruta es relativa. Se toma el origen
 * de la pagina: el proxy vive en el mismo host, detras del mismo nginx.
 */
const urlDeRutas = (camino) => {
  const base = getOsrmBaseUrl()

  if (/^https?:\/\//.test(base)) return new URL(`${base}${camino}`)

  const origen = typeof window === "undefined" ? "http://localhost" : window.location.origin

  return new URL(`${base}${camino}`, origen)
}

const hasValidCoordinates = (point) => {
  return Number.isFinite(Number(point?.lat)) && Number.isFinite(Number(point?.lng))
}

const normalizePoint = (point = {}) => {
  return {
    lat: Number(point.lat),
    lng: Number(point.lng),
  }
}

const samplePoints = (points = [], limit = MAX_ROUTE_GEOMETRY_POINTS) => {
  if (points.length <= limit) return points

  const lastIndex = points.length - 1
  const step = lastIndex / (limit - 1)

  return Array.from({ length: limit }, (_item, index) => {
    return points[Math.round(index * step)]
  })
}

const buildCoordinatesParam = (points = []) => {
  return points
    .map((point) => {
      return `${Number(point.lng).toFixed(6)},${Number(point.lat).toFixed(6)}`
    })
    .join(";")
}

const buildRadiusesParam = (points = [], radiusMeters = DEFAULT_SNAP_RADIUS_METERS) => {
  return points
    .map(() => {
      return String(radiusMeters)
    })
    .join(";")
}

const parseOsrmRoute = (payload = {}) => {
  const route = Array.isArray(payload.routes) ? payload.routes[0] : null
  const coordinates = route?.geometry?.coordinates

  if (!route || !Array.isArray(coordinates) || coordinates.length < 2) {
    throw new Error(payload.message || "No se pudo calcular la ruta por calles.")
  }

  const points = coordinates
    .map(([lng, lat]) => {
      return {
        lat: Number(lat),
        lng: Number(lng),
      }
    })
    .filter(hasValidCoordinates)

  if (points.length < 2) {
    throw new Error("La ruta calculada no tiene geometria suficiente.")
  }

  return {
    provider: "osrm",
    points: samplePoints(points),
    distanceMeters: Number(route.distance || 0),
    durationSeconds: Number(route.duration || 0),
  }
}

const parseOsrmNearestPoint = (payload = {}, radiusMeters = DEFAULT_SNAP_RADIUS_METERS) => {
  const waypoint = Array.isArray(payload.waypoints) ? payload.waypoints[0] : null
  const [lng, lat] = Array.isArray(waypoint?.location) ? waypoint.location : []
  const distanceMeters = Number(waypoint?.distance)

  if (!waypoint || !hasValidCoordinates({ lat, lng }) || !Number.isFinite(distanceMeters)) {
    throw new Error(payload.message || "Marca el punto sobre una calle habilitada.")
  }

  if (distanceMeters > radiusMeters) {
    throw new Error("Marca el punto sobre una calle habilitada.")
  }

  return {
    provider: "osrm",
    lat: Number(lat),
    lng: Number(lng),
    name: waypoint.name || "",
    distanceMeters,
  }
}

export const buildRoutingStopsSignature = (points = []) => {
  return points
    .filter(hasValidCoordinates)
    .map((point) => {
      return `${Number(point.lat).toFixed(6)}:${Number(point.lng).toFixed(6)}`
    })
    .join("|")
}

export const snapOsrmPointToRoad = async ({
  point,
  profile = DEFAULT_PROFILE,
  radiusMeters = DEFAULT_SNAP_RADIUS_METERS,
  signal,
} = {}) => {
  if (!hasValidCoordinates(point)) {
    throw new Error("Marca el punto sobre una calle habilitada.")
  }

  const normalizedPoint = normalizePoint(point)
  const coordinates = buildCoordinatesParam([normalizedPoint])
  const url = urlDeRutas(`/nearest/v1/${encodeURIComponent(profile)}/${coordinates}`)

  url.searchParams.set("number", "1")

  // `credentials: "include"` porque el proxy exige sesion, igual que el
  // resto de `/api`. Sin esto el socket contesta 401 y el mensaje que ve el
  // usuario seria "marca el punto sobre una calle" cuando el problema es
  // que la sesion vencio.
  const response = await fetch(url.toString(), {
    signal,
    credentials: "include",
  })

  const payload = await response.json().catch(() => ({}))

  if (response.status === 401) {
    throw new Error("La sesion vencio. Volve a entrar para calcular rutas.")
  }

  if (!response.ok || payload.code !== "Ok") {
    throw new Error(payload.message || payload.code || "Marca el punto sobre una calle habilitada.")
  }

  return parseOsrmNearestPoint(payload, radiusMeters)
}

/**
 * `snapRadiusMeters` acota cuanto puede alejarse cada punto pedido de una
 * calle. Con un valor chico, un punto que caiga lejos de todo camino hace
 * fallar la peticion ENTERA con `NoSegment`, no solo ese punto.
 *
 * Sirve en el editor de rutas planificadas, donde se hace clic con
 * precision sobre una calle y conviene que avise si el clic no calza.
 * Para dibujar una geocerca es lo contrario: se hace clic donde sea y al
 * zoom que sea, asi que hay que pasar `null` y dejar que OSRM busque el
 * camino mas cercano sin limite.
 */
export const calculateOsrmRoute = async ({
  points = [],
  profile = DEFAULT_PROFILE,
  snapRadiusMeters = DEFAULT_SNAP_RADIUS_METERS,
  signal,
} = {}) => {
  const routePoints = points.map(normalizePoint).filter(hasValidCoordinates)

  if (routePoints.length < 2) {
    throw new Error("La ruta necesita al menos origen y destino.")
  }

  const coordinates = buildCoordinatesParam(routePoints)
  const url = urlDeRutas(`/route/v1/${encodeURIComponent(profile)}/${coordinates}`)

  url.searchParams.set("overview", "full")
  url.searchParams.set("geometries", "geojson")
  url.searchParams.set("steps", "false")
  url.searchParams.set("annotations", "false")

  if (snapRadiusMeters !== null) {
    url.searchParams.set("radiuses", buildRadiusesParam(routePoints, snapRadiusMeters))
  }

  const response = await fetch(url.toString(), {
    signal,
    credentials: "include",
  })

  const payload = await response.json().catch(() => ({}))

  if (response.status === 401) {
    throw new Error("La sesion vencio. Volve a entrar para calcular rutas.")
  }

  if (response.status === 503) {
    throw new Error("El servicio de rutas no esta disponible en este momento.")
  }

  if (!response.ok || payload.code !== "Ok") {
    throw new Error(payload.message || payload.code || "No se pudo calcular la ruta por calles.")
  }

  return parseOsrmRoute(payload)
}
