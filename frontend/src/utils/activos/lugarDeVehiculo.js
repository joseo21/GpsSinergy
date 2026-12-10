/*
 * LO QUE DICE LA COLUMNA «LUGAR» de la tabla de vehiculos de Informes y de
 * «Elegir vehículos» (10-12-2026): la direccion REAL, de nuestro
 * geocodificador (/api/geocode/lookup, la misma de la Flota), o «—».
 *
 * La API manda en `direccion` el texto «Ultima ubicacion registrada de …»
 * cuando no tiene la direccion, y mientras se busca el servicio devuelve
 * «Buscando dirección…» o «Sin dirección». Nada de eso es un lugar.
 */
import {
  DIRECCION_IMPOSIBLE,
  DIRECCION_PENDIENTE,
  isResolvableAddressPlaceholder,
} from "../../services/location/reverseGeocodingService.js"

export const SIN_LUGAR = "—"

export const lugarVisible = (texto) => {
  const t = String(texto ?? "").trim()
  if (!t || t === DIRECCION_PENDIENTE || t === DIRECCION_IMPOSIBLE) return SIN_LUGAR
  return isResolvableAddressPlaceholder(t) ? SIN_LUGAR : t
}
