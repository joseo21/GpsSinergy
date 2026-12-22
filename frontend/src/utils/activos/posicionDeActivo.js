/**
 * La posicion de un activo para dibujarlo en el mapa, o `null` si no
 * tiene.
 *
 * `Number(null)` y `Number("")` son CERO en JavaScript, asi que un
 * equipo que la API manda con `lat: null` --nunca reporto, o su ultimo
 * paquete no traia fix-- pasaba el `Number.isFinite` y se dibujaba en el
 * 0,0, frente a Africa. Y como el encuadre inicial incluye a todos los
 * dibujados, el mapa de la flota abria mostrando medio Atlantico (visto
 * en produccion el 11-11-2026, con 4 equipos sin posicion). Hay que
 * preguntar por el campo ANTES de convertirlo: es la misma trampa que el
 * umbral vacio de las reglas, anotada en CLAUDE.md.
 */
const vacio = (v) => v === null || v === undefined || (typeof v === "string" && v.trim() === "")

export const posicionDeActivo = (activo) => {
  if (!activo || vacio(activo.lat) || vacio(activo.lng)) return null
  // SIN GPS (tanda 7): su ultima posicion es del equipo que tenia, no de
  // ahora, asi que no se dibuja en el mapa.
  if (String(activo.estado || "").toLowerCase() === "sin_gps") return null

  const lat = Number(activo.lat)
  const lng = Number(activo.lng)

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null

  return [lat, lng]
}
