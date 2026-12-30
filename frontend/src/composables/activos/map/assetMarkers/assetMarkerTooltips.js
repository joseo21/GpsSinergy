import { patenteDeVehiculo } from "../../../../utils/activos/nombreDeVehiculo.js"
import { globoCerrado } from "../globoDelMapa.js"
import { estaOffline } from "../../../../utils/activos/velocidadVigente.js"
import { normalizeSignatureValue } from "../../../../utils/mapSignatureUtils.js"
import {
  getGeofenceLocationLabelForAsset,
  getRouteProgressLabelForAsset,
  lugarConGeocerca,
} from "../../../../utils/activos/geofenceMembershipUtils.js"
import {
  formatPendingAddress,
  getCachedReverseGeocodeAddress,
  getReverseGeocodeCoordinates,
  getReverseGeocodeKey,
  isResolvableAddressPlaceholder,
  reverseGeocodeCoordinates,
} from "../../../../services/location/reverseGeocodingService.js"
// En el mapa el hover YA es el tooltip, asi que aca no va un `title`
// anidado: Leaflet los dibuja sin eventos de puntero y no dispararia nunca.
// La etiqueta corta ya distingue "Ayer 11:03" de "11:03:11".
import {
  formatLastReportLabel,
  getLastReportTime,
} from "../../../../utils/activos/lastReportLabel.js"

const TOOLTIP_ADDRESS_FAILED_RETRY_MS = 30 * 1000

const pendingTooltipAddressKeys = new Set()
const failedTooltipAddressByKey = new Map()

const getActivoTooltipLabel = (activo) => {
  return (
    activo.nombrePantalla ||
    activo.displayName ||
    activo.vehiculo ||
    activo.patente ||
    activo.patent ||
    activo.name ||
    "Activo"
  )
}

const getActivoStatusLabel = (estado) => {
  const labels = {
    moving: "Ruta",
    idle: "Espera",
    stopped: "Detenido",
    offline: "Offline",
    nunca: "Nunca reportó",
  }

  return labels[estado] || "Sin estado"
}

const getActivoSpeedLabel = (activo) => {
  const speedValue = activo.velocidad ?? activo.velocidad_kmh ?? activo.speed

  if (speedValue === null || speedValue === undefined || speedValue === "") return "0 km/h"

  const speedText = String(speedValue)

  if (speedText.toLowerCase().includes("km/h")) return speedText

  const numericSpeed = Number(speedValue)

  if (!Number.isFinite(numericSpeed)) return speedText

  return `${numericSpeed.toFixed(1)} km/h`
}

const getActivoLastReportLabel = (activo) => {
  // El instante crudo PRIMERO: `datosUlt` ya viene formateado y volver a
  // parsearlo solo puede perder informacion. Antes se miraba primero y por
  // eso el tooltip repetia la etiqueta de la tabla en vez de calcularla.
  const instante = getLastReportTime(activo)

  if (instante !== null) return formatLastReportLabel(new Date(instante))

  return activo.datosUlt || "-"
}


const getActivoCoordinateLabel = (value) => {
  const numericValue = Number(value)

  if (!Number.isFinite(numericValue)) return "-"

  return numericValue.toFixed(5)
}

const getActivoAddressLabel = (
  activo,
  geofences = [],
  { useGeofenceLocationAddress = true, direccionFallo = false } = {},
) => {
  void geofences; void useGeofenceLocationAddress
  const existingAddress =
    activo.resolvedAddress ||
    activo.address ||
    activo.direccion ||
    activo.lastPosition ||
    activo.ubicacion ||
    ""

  if (!isResolvableAddressPlaceholder(existingAddress)) return existingAddress

  const coordinates = getReverseGeocodeCoordinates(activo)
  const cachedAddress = getCachedReverseGeocodeAddress(coordinates)

  if (cachedAddress) return cachedAddress

  // Las coordenadas ya estan en la fila GPS de este mismo tooltip: ponerlas
  // tambien en "Dir." no agrega nada y disfraza de dato resuelto lo que
  // todavia se esta buscando.
  return formatPendingAddress(coordinates, { fallo: direccionFallo })
}

const escapeTooltipHtml = (value) => {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;")
}

export const getActivoTooltipContent = (
  activo,
  geofences = [],
  { useGeofenceLocationAddress = true, direccionFallo = false } = {},
) => {
  const label = escapeTooltipHtml(getActivoTooltipLabel(activo))
  // La patente SOLO si esta cargada (20-11-2026): nunca «Sin patente».
  const patent = escapeTooltipHtml(patenteDeVehiculo(activo))
  const status = escapeTooltipHtml(getActivoStatusLabel(activo.estado))
  // Offline: la velocidad va con la fecha del ultimo reporte, nunca sola.
  const speed = escapeTooltipHtml(
    estaOffline(activo)
      ? `— (${getActivoSpeedLabel(activo)} el ${getActivoLastReportLabel(activo)})`
      : getActivoSpeedLabel(activo),
  )
  const lastReport = escapeTooltipHtml(getActivoLastReportLabel(activo))
  // Dentro de una geocerca (con «Usar geocerca como dirección»): su nombre,
  // o por donde va en una ruta, y debajo en gris la direccion real.
  const geocerca = useGeofenceLocationAddress
    ? getRouteProgressLabelForAsset(activo, geofences) ||
      getGeofenceLocationLabelForAsset(activo, geofences, { enabled: true })
    : ""
  const lugar = lugarConGeocerca(
    getActivoAddressLabel(activo, geofences, { useGeofenceLocationAddress, direccionFallo }),
    geocerca,
  )
  const address = lugar.secundaria
    ? `${escapeTooltipHtml(lugar.principal)}<br><span class="opacity-60">${escapeTooltipHtml(lugar.secundaria)}</span>`
    : escapeTooltipHtml(lugar.principal)
  const lat = escapeTooltipHtml(getActivoCoordinateLabel(activo.lat))
  const lng = escapeTooltipHtml(getActivoCoordinateLabel(activo.lng))

  return `
      <div class="min-w-[190px] max-w-[280px] text-left leading-tight">
        <div class="font-black">${label}</div>
        <div class="mt-0.5 text-[10px] font-bold opacity-80">${patent ? `${patent} - ` : ""}${status}</div>
        <div class="mt-1 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-[10px] font-bold opacity-90">
          <span class="opacity-70">Vel.</span><span>${speed}</span>
          <span class="opacity-70">Ult.</span><span>${lastReport}</span>
          <span class="opacity-70">Dir.</span><span class="whitespace-normal leading-snug">${address}</span>
          <span class="opacity-70">GPS</span><span>${lat}, ${lng}</span>
        </div>
      </div>
    `
}

export function createAssetMarkerTooltipController({
  normalizeId,
  latestActivosById,
  getMarkerKind,
  getGeofences = () => [],
  getUseGeofenceLocationAddress = () => true,
}) {
  const bindActivoTooltipWithAddress = (marker, activo, { permanent = false, address } = {}) => {
    bindActivoTooltip(
      marker,
      address
        ? {
            ...activo,
            address,
            direccion: address,
            lastPosition: address,
            resolvedAddress: address,
          }
        : activo,
      {
        permanent,
      },
    )
  }

  const shouldRetryAddressResolve = (key) => {
    const failedAt = failedTooltipAddressByKey.get(key)

    return !failedAt || Date.now() - failedAt >= TOOLTIP_ADDRESS_FAILED_RETRY_MS
  }

  const resolveTooltipAddress = async (marker, activo, { permanent = false } = {}) => {
    const existingAddress = getActivoAddressLabel(activo, getGeofences(), {
      useGeofenceLocationAddress: getUseGeofenceLocationAddress(),
    })

    if (!isResolvableAddressPlaceholder(existingAddress)) return

    const coordinates = getReverseGeocodeCoordinates(activo)
    const key = getReverseGeocodeKey(coordinates)

    if (!key || pendingTooltipAddressKeys.has(key) || !shouldRetryAddressResolve(key)) return

    const cachedAddress = getCachedReverseGeocodeAddress(coordinates)

    if (cachedAddress) {
      bindActivoTooltipWithAddress(marker, activo, {
        permanent,
        address: cachedAddress,
      })
      return
    }

    pendingTooltipAddressKeys.add(key)

    try {
      const address = await reverseGeocodeCoordinates(coordinates)

      if (!address) {
        failedTooltipAddressByKey.set(key, Date.now())
        // Redibujar para que el tooltip abierto pase de "Buscando
        // direccion..." a "Sin direccion" ahora y no en el proximo hover.
        bindActivoTooltip(marker, activo, { permanent })
        return
      }

      failedTooltipAddressByKey.delete(key)
      bindActivoTooltipWithAddress(marker, activo, {
        permanent,
        address,
      })
    } finally {
      pendingTooltipAddressKeys.delete(key)
    }
  }

  const buildMarkerTooltipSignature = (activo) => {
    const geofenceLocationLabel = getGeofenceLocationLabelForAsset(activo, getGeofences(), {
      enabled: getUseGeofenceLocationAddress(),
    })

    return [
      getMarkerKind(activo),
      activo.id,
      activo.vehiculo,
      activo.nombrePantalla,
      activo.displayName,
      activo.patente,
      activo.patent,
      activo.name,
      activo.estado,
      activo.velocidad,
      activo.velocidad_kmh,
      activo.speed,
      activo.datosUlt,
      activo.timestamp,
      activo.lastTelemetryAt,
      activo.lastReport,
      activo.address,
      activo.direccion,
      activo.lastPosition,
      activo.ubicacion,
      activo.resolvedAddress,
      geofenceLocationLabel,
      activo.lat,
      activo.lng,
    ]
      .map(normalizeSignatureValue)
      .join(":")
  }

  // Si la busqueda de esta coordenada ya fallo y todavia no toca
  // reintentar, no hay nada en camino: decir "Buscando direccion..."
  // seria una espera que nadie esta esperando.
  const direccionYaFallo = (activo) => {
    const key = getReverseGeocodeKey(getReverseGeocodeCoordinates(activo))

    return Boolean(key) && !shouldRetryAddressResolve(key)
  }

  const bindActivoTooltip = (marker, activo, { permanent: pedidoPermanente = false } = {}) => {
    // Con el globo cerrado (clic en el mapa o Esc) el elegido deja de mostrarlo
    // fijo; al pasar el cursor se ve igual (30-12-2026, 24e25951).
    const permanent = pedidoPermanente && !globoCerrado.value
    const content = getActivoTooltipContent(activo, getGeofences(), {
      useGeofenceLocationAddress: getUseGeofenceLocationAddress(),
      direccionFallo: direccionYaFallo(activo),
    })
    const currentTooltip = marker.getTooltip?.()

    if (currentTooltip && Boolean(currentTooltip.options?.permanent) === permanent) {
      currentTooltip.setContent(content)
      return
    }
    if (currentTooltip) marker.unbindTooltip()

    marker.bindTooltip(content, {
      permanent,
      direction: "top",
      sticky: !permanent,
      offset: permanent ? [0, -12] : [0, -8],
      className: "sinergy-tooltip",
    })
  }

  const bindActivoTooltipOpenRefresh = (marker, activo, { permanent = false } = {}) => {
    marker.on("tooltipopen", () => {
      const markerId = normalizeId(activo?.id)
      const latestActivo = latestActivosById.get(markerId) || activo

      bindActivoTooltip(marker, latestActivo, {
        permanent,
      })
      resolveTooltipAddress(marker, latestActivo, {
        permanent,
      })
    })
  }

  const bindLazyActivoTooltip = (marker, activo) => {
    marker.on("mouseover", () => {
      const markerId = normalizeId(activo?.id)
      const latestActivo = latestActivosById.get(markerId) || activo

      bindActivoTooltip(marker, latestActivo)
      marker.openTooltip?.()
      resolveTooltipAddress(marker, latestActivo)
    })
  }

  const bindSelectedActivoTooltip = (marker, activo) => {
    bindActivoTooltip(marker, activo, {
      permanent: true,
    })
    resolveTooltipAddress(marker, activo, {
      permanent: true,
    })
  }

  return {
    buildMarkerTooltipSignature,
    bindActivoTooltip,
    bindActivoTooltipOpenRefresh,
    bindLazyActivoTooltip,
    bindSelectedActivoTooltip,
  }
}
