import { readJsonStorage, readStorageValue, writeJsonStorage } from "../storage/browserStorage.js"
import {
  buscarEnCacheCompartido,
  claveCompartida,
  guardarEnCacheCompartido,
} from "./sharedGeocodeCache.js"

const CACHE_KEY = "sinergy-reverse-geocoding-cache-v1"
const PROVIDER_OVERRIDE_KEY = "sinergy-reverse-geocoding-url"
const DEFAULT_PROVIDER_URL = "https://nominatim.openstreetmap.org/reverse"
const REQUEST_INTERVAL_MS = 1100
const MAX_CACHE_ENTRIES = 800
const COORDINATE_CACHE_DECIMALS = 4
const DEFAULT_SOURCE_RESOLVE_LIMIT = 60

export const REVERSE_GEOCODING_ATTRIBUTION = "Direcciones por OpenStreetMap"

let memoryCache = null
let lastRequestAt = 0
let requestQueue = Promise.resolve()
const pendingRequests = new Map()

const wait = (milliseconds) => {
  return new Promise((resolve) => {
    window.setTimeout(resolve, milliseconds)
  })
}

const readCache = () => {
  if (memoryCache) return memoryCache

  memoryCache = readJsonStorage(CACHE_KEY, {})

  return memoryCache
}

const persistCache = () => {
  const entries = Object.entries(memoryCache || {})

  if (entries.length > MAX_CACHE_ENTRIES) {
    memoryCache = Object.fromEntries(entries.slice(entries.length - MAX_CACHE_ENTRIES))
  }

  writeJsonStorage(CACHE_KEY, memoryCache || {})
}

const getRuntimeProviderUrl = () => {
  if (typeof window === "undefined") return DEFAULT_PROVIDER_URL

  return (
    window.__SINERGY_REVERSE_GEOCODING_URL__ ||
    readStorageValue(PROVIDER_OVERRIDE_KEY) ||
    import.meta.env?.VITE_REVERSE_GEOCODING_URL ||
    DEFAULT_PROVIDER_URL
  )
}

export const isReverseGeocodingEnabled = () => {
  return import.meta.env?.VITE_REVERSE_GEOCODING_ENABLED !== "false"
}

const parseCoordinate = (value) => {
  // `Number("")` es 0, y `??` no descarta la cadena vacia: sin esta guarda
  // un equipo con la longitud vacia se geocodifica en el meridiano cero --
  // el golfo de Guinea -- y la pantalla muestra una direccion de Africa
  // como si fuera un dato del equipo. Lo que falta no vale cero.
  if (value === null || value === undefined) return null
  if (typeof value === "string" && !value.trim()) return null

  if (Number.isFinite(Number(value))) return Number(value)

  const match = String(value ?? "").match(/-?\d+(?:[.,]\d+)?/)

  if (!match) return null

  const parsedValue = Number(match[0].replace(",", "."))

  return Number.isFinite(parsedValue) ? parsedValue : null
}

export const getReverseGeocodeCoordinates = (source = {}) => {
  const values = source.values || {}
  const report = source.report || source.generatedEvent?.report || {}
  const itineraryRow = source.itineraryRow || {}
  const asset = source.asset || {}
  const lat = parseCoordinate(
    source.lat ??
      source.latitude ??
      source.latitud ??
      itineraryRow.lat ??
      itineraryRow.latitude ??
      itineraryRow.latitud ??
      report.lat ??
      report.latitude ??
      report.latitud ??
      asset.lat ??
      asset.latitude ??
      asset.latitud ??
      values.lat ??
      values.latitude ??
      values.latitud,
  )
  const lng = parseCoordinate(
    source.lng ??
      source.lon ??
      source.longitude ??
      source.longitud ??
      itineraryRow.lng ??
      itineraryRow.lon ??
      itineraryRow.longitude ??
      itineraryRow.longitud ??
      report.lng ??
      report.lon ??
      report.longitude ??
      report.longitud ??
      asset.lng ??
      asset.lon ??
      asset.longitude ??
      asset.longitud ??
      values.lng ??
      values.lon ??
      values.longitude ??
      values.longitud,
  )

  if (lat === null || lng === null) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null

  return { lat, lng }
}

export const getReverseGeocodeKey = (coordinates) => {
  const lat = parseCoordinate(coordinates?.lat)
  const lng = parseCoordinate(coordinates?.lng)

  if (lat === null || lng === null) return ""

  return `${lat.toFixed(COORDINATE_CACHE_DECIMALS)},${lng.toFixed(COORDINATE_CACHE_DECIMALS)}`
}

export const formatFallbackCoordinateAddress = (coordinates) => {
  const key = getReverseGeocodeKey(coordinates)

  return key ? `Coordenadas ${key.replace(",", ", ")}` : "Sin direccion"
}

/* Lo que se muestra mientras la direccion todavia no llego. */
export const DIRECCION_PENDIENTE = "Buscando dirección…"
/* Lo que se muestra cuando ya se sabe que no va a llegar. */
export const DIRECCION_IMPOSIBLE = "Sin dirección"

/**
 * Que poner en pantalla cuando no hay direccion todavia.
 *
 * Las coordenadas NO son una direccion: "Coordenadas -33.45, -70.66" en la
 * celda de ubicacion parece un dato resuelto y es un dato que falta, y el
 * usuario no tiene como distinguir "el geocodificador no contesto todavia"
 * de "esta coordenada no tiene calle". Los dos estados se dicen con
 * palabras; las coordenadas viven en el tooltip y en sus propias columnas,
 * donde son lo que son.
 *
 * Sin coordenada no hay nada que esperar: es `DIRECCION_IMPOSIBLE` directo.
 */
export const formatPendingAddress = (coordinates, { fallo = false } = {}) => {
  if (!getReverseGeocodeKey(coordinates)) return DIRECCION_IMPOSIBLE

  return fallo ? DIRECCION_IMPOSIBLE : DIRECCION_PENDIENTE
}

export const getCachedReverseGeocodeAddress = (coordinates) => {
  const key = getReverseGeocodeKey(coordinates)

  if (!key) return ""

  return readCache()[key] || ""
}

const withResolvedAddressValue = (source = {}, address = "") => {
  const values = source.values ? { ...source.values } : null
  const itineraryRow = source.itineraryRow ? { ...source.itineraryRow, address } : null

  if (values) {
    values.address = address
    if (Object.hasOwn(values, "lastPosition")) values.lastPosition = address
  }

  return {
    ...source,
    address,
    direccion: address,
    lastPosition: address,
    resolvedAddress: address,
    ...(values ? { values } : {}),
    ...(itineraryRow ? { itineraryRow } : {}),
  }
}

export const isResolvableAddressPlaceholder = (value) => {
  const rawText = String(value ?? "").trim()
  const text = rawText
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")

  if (!text || text === "-") return true

  const coordinateValues = rawText.match(/-?\d+(?:[.,]\d+)?/g)
  const coordinateOnlyText = rawText.replace(/[0-9.,\-\s()]/g, "")

  if (coordinateValues?.length === 2 && !coordinateOnlyText) return true

  return [
    "sin direccion",
    "buscando direccion",
    "ubicacion actual",
    "ubicacion pendiente",
    "ubicacion pendiente de reporte gps",
    "ultima ubicacion registrada",
    "ultima ubicacion",
    "reporte gps",
    "coordenadas",
  ].some((placeholder) => text.includes(placeholder))
}

const normalizeCoordinates = ({ lat, lng } = {}) => {
  const parsedLat = parseCoordinate(lat)
  const parsedLng = parseCoordinate(lng)

  if (parsedLat === null || parsedLng === null) return null
  if (parsedLat < -90 || parsedLat > 90 || parsedLng < -180 || parsedLng > 180) return null

  return {
    lat: parsedLat,
    lng: parsedLng,
  }
}

export const getRouteTripEndpointCoordinates = (source = {}, endpoint = "start") => {
  const values = source.values || {}
  const report = source.report || source.generatedEvent?.report || {}
  const points = Array.isArray(source.routeTrip?.points) ? source.routeTrip.points : []
  const routePoint = endpoint === "end" ? points.at(-1) : points[0]
  const pointCoordinates = normalizeCoordinates(routePoint)

  if (pointCoordinates) return pointCoordinates

  if (endpoint === "end") {
    return normalizeCoordinates({
      lat:
        source.destinationLat ??
        source.endLat ??
        report.destinationLat ??
        report.endLat ??
        values.destinationLat ??
        values.endLat,
      lng:
        source.destinationLng ??
        source.destinationLon ??
        source.endLng ??
        source.endLon ??
        report.destinationLng ??
        report.destinationLon ??
        report.endLng ??
        report.endLon ??
        values.destinationLng ??
        values.destinationLon ??
        values.endLng ??
        values.endLon,
    })
  }

  return normalizeCoordinates({
    lat: source.startLat ?? report.startLat ?? values.startLat ?? source.lat ?? report.lat,
    lng:
      source.startLng ??
      source.startLon ??
      report.startLng ??
      report.startLon ??
      values.startLng ??
      values.startLon ??
      source.lng ??
      source.lon ??
      report.lng ??
      report.lon,
  })
}

export const getRouteTripEndpointAddressValue = (source = {}, endpoint = "start") => {
  const values = source.values || {}
  const report = source.report || source.generatedEvent?.report || {}

  if (endpoint === "end") {
    return (
      source.routeTrip?.endAddress ||
      values.tripDestination ||
      report.tripDestination ||
      source.tripDestination ||
      ""
    )
  }

  return (
    source.routeTrip?.startAddress ||
    values.tripOrigin ||
    report.tripOrigin ||
    source.tripOrigin ||
    ""
  )
}

export const shouldResolveRouteTripEndpointReverseGeocode = (source = {}, endpoint = "start") => {
  if (!isResolvableAddressPlaceholder(getRouteTripEndpointAddressValue(source, endpoint))) {
    return false
  }

  return Boolean(getRouteTripEndpointCoordinates(source, endpoint))
}

export const withResolvedRouteTripEndpointAddresses = (
  source = {},
  { startAddress = "", endAddress = "" } = {},
) => {
  const values = source.values ? { ...source.values } : null
  const report = source.report ? { ...source.report } : null
  const routeTrip = source.routeTrip ? { ...source.routeTrip } : null

  if (startAddress) {
    if (values) values.tripOrigin = startAddress
    if (report) report.tripOrigin = startAddress
    if (routeTrip) routeTrip.startAddress = startAddress
  }

  if (endAddress) {
    if (values) values.tripDestination = endAddress
    if (report) report.tripDestination = endAddress
    if (routeTrip) routeTrip.endAddress = endAddress
  }

  return {
    ...source,
    ...(values ? { values } : {}),
    ...(report ? { report } : {}),
    ...(routeTrip ? { routeTrip } : {}),
  }
}

export const getExistingAddressValue = (source = {}) => {
  const values = source.values || {}
  const report = source.report || source.generatedEvent?.report || {}
  const itineraryRow = source.itineraryRow || {}
  const asset = source.asset || {}

  return (
    source.resolvedAddress ||
    source.address ||
    source.direccion ||
    source.lastPosition ||
    itineraryRow.address ||
    values.address ||
    values.lastPosition ||
    report.address ||
    report.direccion ||
    report.lastPosition ||
    asset.address ||
    asset.direccion ||
    asset.lastPosition ||
    ""
  )
}

export const shouldResolveReverseGeocode = (source = {}) => {
  if (!isResolvableAddressPlaceholder(getExistingAddressValue(source))) return false

  return Boolean(getReverseGeocodeCoordinates(source))
}

const buildProviderUrl = (coordinates) => {
  const providerUrl = getRuntimeProviderUrl()
  const baseUrl = typeof window === "undefined" ? DEFAULT_PROVIDER_URL : window.location.origin
  const url = new URL(providerUrl, baseUrl)

  url.searchParams.set("format", "jsonv2")
  url.searchParams.set("lat", String(coordinates.lat))
  url.searchParams.set("lon", String(coordinates.lng))
  url.searchParams.set("zoom", "18")
  url.searchParams.set("addressdetails", "1")
  url.searchParams.set("accept-language", "es")

  return url
}

const buildAddressLabel = (payload = {}) => {
  const address = payload.address || {}
  const road = address.road || address.pedestrian || address.footway || address.path
  const houseNumber = address.house_number
  const street = [road, houseNumber].filter(Boolean).join(" ")
  const locality =
    address.neighbourhood ||
    address.suburb ||
    address.city_district ||
    address.city ||
    address.town ||
    address.village ||
    address.municipality
  const region = address.state || address.region || address.county
  const label = [street, locality, region].filter(Boolean).join(", ")

  return label || payload.display_name || ""
}

const runQueuedRequest = async (request) => {
  requestQueue = requestQueue
    .catch(() => null)
    .then(async () => {
      const elapsed = Date.now() - lastRequestAt

      if (elapsed < REQUEST_INTERVAL_MS) {
        await wait(REQUEST_INTERVAL_MS - elapsed)
      }

      lastRequestAt = Date.now()

      return request()
    })

  return requestQueue
}

export const reverseGeocodeCoordinates = async (coordinates) => {
  if (
    !isReverseGeocodingEnabled() ||
    typeof window === "undefined" ||
    typeof fetch !== "function"
  ) {
    return null
  }

  const key = getReverseGeocodeKey(coordinates)

  if (!key) return null

  const cache = readCache()

  if (cache[key]) return cache[key]
  if (pendingRequests.has(key)) return pendingRequests.get(key)

  const request = runQueuedRequest(async () => {
    try {
      const response = await fetch(buildProviderUrl(coordinates), {
        headers: {
          Accept: "application/json",
        },
      })

      if (!response.ok) return null

      const payload = await response.json()
      const address = buildAddressLabel(payload)

      if (!address) return null

      memoryCache = {
        ...readCache(),
        [key]: address,
      }
      persistCache()

      return address
    } catch {
      return null
    } finally {
      pendingRequests.delete(key)
    }
  })

  pendingRequests.set(key, request)

  return request
}

/**
 * Llena el cache local con lo que el compartido ya tenga.
 *
 * Junta las coordenadas de todas las filas que hoy no tienen direccion,
 * pregunta UNA vez y guarda lo que vuelve. Despues, el resolvedor fila
 * por fila las encuentra en el cache local y no sale a la red.
 */
const sembrarDesdeCacheCompartido = async (
  rows,
  { resolveAddresses = true, resolveTripEndpoints = false } = {},
) => {
  const porClaveDeServidor = new Map()
  const cache = readCache()

  const anotar = (coordinates, existingAddress) => {
    if (!coordinates || !isResolvableAddressPlaceholder(existingAddress)) return

    const claveLocal = getReverseGeocodeKey(coordinates)

    if (!claveLocal || cache[claveLocal]) return

    porClaveDeServidor.set(claveCompartida(coordinates.lat, coordinates.lng), {
      claveLocal,
      lat: coordinates.lat,
      lng: coordinates.lng,
    })
  }

  rows.forEach((source) => {
    if (resolveAddresses) {
      anotar(getReverseGeocodeCoordinates(source), getExistingAddressValue(source))
    }

    if (resolveTripEndpoints) {
      anotar(
        getRouteTripEndpointCoordinates(source, "start"),
        getRouteTripEndpointAddressValue(source, "start"),
      )
      anotar(
        getRouteTripEndpointCoordinates(source, "end"),
        getRouteTripEndpointAddressValue(source, "end"),
      )
    }
  })

  if (!porClaveDeServidor.size) return

  /*
   * `urgent` porque esto sale de una pantalla o un informe que alguien
   * esta pidiendo ahora. Lo que falte se encola del lado del servidor en
   * este mismo viaje y se adelanta al relleno de fondo: con una consulta
   * por segundo, un barrido historico taparia por horas al que espera.
   */
  const encontradas = await buscarEnCacheCompartido(
    Array.from(porClaveDeServidor.values()).map(({ lat, lng }) => ({ lat, lng })),
    { priority: "urgent" },
  )

  if (!encontradas.size) return

  const nuevas = {}

  encontradas.forEach((direccion, claveDeServidor) => {
    const item = porClaveDeServidor.get(claveDeServidor)

    if (item) nuevas[item.claveLocal] = direccion
  })

  memoryCache = { ...readCache(), ...nuevas }
  persistCache()
}

export const resolveReverseGeocodedSources = async (
  sources = [],
  {
    limit = DEFAULT_SOURCE_RESOLVE_LIMIT,
    fetchMissing = true,
    enabled = true,
    resolveAddresses = true,
    resolveTripEndpoints = false,
  } = {},
) => {
  const rows = Array.isArray(sources) ? sources : []

  if (enabled === false || !isReverseGeocodingEnabled()) {
    return rows
  }

  const resolvedAddressByKey = new Map()
  const resolveLimit = Math.max(0, Number(limit) || 0)
  let resolvedMissingCount = 0
  /* Lo que resuelva ESTE navegador, para dejarselo a los demas. */
  const resueltasAhora = []

  const resolveAddress = async ({ existingAddress = "", coordinates = null } = {}) => {
    if (!isResolvableAddressPlaceholder(existingAddress)) {
      return existingAddress
    }

    if (!coordinates) return existingAddress || "Sin direccion"

    const key = getReverseGeocodeKey(coordinates)

    if (!key) return existingAddress || "Sin direccion"
    if (resolvedAddressByKey.has(key)) return resolvedAddressByKey.get(key)

    const cachedAddress = getCachedReverseGeocodeAddress(coordinates)

    if (cachedAddress) {
      resolvedAddressByKey.set(key, cachedAddress)
      return cachedAddress
    }

    if (fetchMissing && resolvedMissingCount < resolveLimit) {
      resolvedMissingCount += 1
      const address = await reverseGeocodeCoordinates(coordinates)

      if (address) {
        resolvedAddressByKey.set(key, address)
        resueltasAhora.push({ lat: coordinates.lat, lng: coordinates.lng, address })

        return address
      }
    }

    const fallbackAddress = formatFallbackCoordinateAddress(coordinates)

    resolvedAddressByKey.set(key, fallbackAddress)
    return fallbackAddress
  }

  /*
   * Antes de pedirle nada al proveedor, preguntarle al cache compartido
   * por TODAS las coordenadas que faltan, de una sola vez.
   *
   * Es una llamada contra decenas: resolver una por una a un pedido por
   * segundo es lo que hacia que un informe de 200 filas tardara mas de
   * tres minutos. Lo que el cache devuelve se siembra en el local, asi
   * que el bucle de abajo lo encuentra y no sale a la red.
   */
  await sembrarDesdeCacheCompartido(rows, {
    resolveAddresses,
    resolveTripEndpoints,
  })

  const resolvedRows = []

  for (const source of rows) {
    let resolvedRow = source

    if (resolveAddresses) {
      const address = await resolveAddress({
        existingAddress: getExistingAddressValue(source),
        coordinates: getReverseGeocodeCoordinates(source),
      })

      resolvedRow = withResolvedAddressValue(resolvedRow, address)
    }

    if (resolveTripEndpoints) {
      const startAddress = await resolveAddress({
        existingAddress: getRouteTripEndpointAddressValue(source, "start"),
        coordinates: getRouteTripEndpointCoordinates(source, "start"),
      })
      const endAddress = await resolveAddress({
        existingAddress: getRouteTripEndpointAddressValue(source, "end"),
        coordinates: getRouteTripEndpointCoordinates(source, "end"),
      })

      resolvedRow = withResolvedRouteTripEndpointAddresses(resolvedRow, {
        startAddress,
        endAddress,
      })
    }

    resolvedRows.push(resolvedRow)
  }

  // Sin await: guardar es un favor para el proximo, no algo de lo que
  // dependa esta pantalla.
  if (resueltasAhora.length) {
    guardarEnCacheCompartido(resueltasAhora).catch(() => {})
  }

  return resolvedRows
}
