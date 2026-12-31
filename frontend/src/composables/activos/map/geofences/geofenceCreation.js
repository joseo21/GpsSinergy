import { makeGeofenceId, normalizePoint } from "../../../../utils/geofenceMapUtils.js"
import { getFallbackGeofenceName } from "../../../../utils/geofenceUtils.js"

import { geofenceStyle, getGeofenceMapColor } from "./geofenceMapStyles.js"

const getDraftGeofenceOptions = (props, type) => {
  const options = props.draftGeofenceOptions || {}
  const fallbackName = getFallbackGeofenceName(props.geofences || [], type)
  const color = getGeofenceMapColor(options, geofenceStyle.color)

  const opacidad = Number(options.opacity)
  return {
    name: String(options.name || fallbackName).trim() || fallbackName,
    groupName: String(options.groupName || "").trim(),
    color,
    // El relleno y la descripcion (0078, 31-12-2026, 547d2092).
    ...(type !== "route" && Number.isFinite(opacidad) && opacidad > 0 ? { opacity: opacidad } : {}),
    ...(String(options.description || "").trim() ? { description: String(options.description).trim() } : {}),
  }
}

export const createPolygonGeofence = ({ props, points }) => {
  const options = getDraftGeofenceOptions(props, "polygon")

  return {
    id: makeGeofenceId(),
    name: options.name,
    groupName: options.groupName,
    type: "polygon",
    color: options.color,
    ...(options.opacity ? { opacity: options.opacity } : {}),
    ...(options.description ? { description: options.description } : {}),
    coordinates: points.map((point) => normalizePoint(point)),
    createdAt: new Date().toISOString(),
  }
}

export const TOLERANCIA_RUTA_POR_DEFECTO = 100

/**
 * `points` es la geometria final de la ruta, que no tiene por que ser lo
 * que la persona clickeo: si el trazado por calles esta disponible, son
 * los cientos de puntos que devuelve OSRM siguiendo el camino real.
 *
 * La tolerancia sale del formulario. Antes estaba fija en 100 m y no
 * habia forma de cambiarla desde la interfaz, asi que el ancho del
 * corredor era el mismo para una ruta urbana y para una faena.
 */
export const createRouteGeofence = ({ props, points, marcados = null }) => {
  const options = getDraftGeofenceOptions(props, "route")
  const tolerancia = Number(props.draftGeofenceOptions?.toleranceMeters)

  return {
    id: makeGeofenceId(),
    name: options.name,
    groupName: options.groupName,
    type: "route",
    color: options.color,
    ...(options.opacity ? { opacity: options.opacity } : {}),
    ...(options.description ? { description: options.description } : {}),
    toleranceMeters:
      Number.isFinite(tolerancia) && tolerancia > 0
        ? Math.round(tolerancia)
        : TOLERANCIA_RUTA_POR_DEFECTO,
    coordinates: points.map((point) => normalizePoint(point)),
    ...(Array.isArray(marcados) && marcados.length >= 2
      ? { marcados: marcados.map((point) => normalizePoint(point)) }
      : {}),
    createdAt: new Date().toISOString(),
  }
}

export const createCircleGeofence = ({ props, center, edge }) => {
  const radius = Math.round(center.distanceTo(edge))

  if (radius < 10) return null

  const options = getDraftGeofenceOptions(props, "circle")

  return {
    id: makeGeofenceId(),
    name: options.name,
    groupName: options.groupName,
    type: "circle",
    color: options.color,
    ...(options.opacity ? { opacity: options.opacity } : {}),
    ...(options.description ? { description: options.description } : {}),
    center: normalizePoint(center),
    radius,
    createdAt: new Date().toISOString(),
  }
}
