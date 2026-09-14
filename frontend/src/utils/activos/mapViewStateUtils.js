/**
 * El estado del mapa que se guarda en un espacio de trabajo.
 *
 * Lo visual del mapa -- donde esta parado, con que capa y que se ve
 * encima -- es lo que mas cuesta reconstruir a mano cuando uno vuelve a
 * una vista: el filtro se vuelve a elegir en dos clics, pero encontrar
 * otra vez el mismo encuadre no.
 *
 * Todo lo que vuelve se sanea. Un espacio guardado hace meses puede
 * traer una capa que ya no existe, un zoom de 99 o un centro en NaN, y
 * nada de eso puede dejar el mapa en un estado del que no se pueda salir
 * con la interfaz.
 */

export const MAP_TYPES = ["standard", "satellite", "light", "voyager", "hot"]

export const DEFAULT_MAP_TYPE = "standard"

/* Los limites reales de Leaflet con estas capas. */
const ZOOM_MINIMO = 2
const ZOOM_MAXIMO = 20

const numeroEntre = (valor, minimo, maximo) => {
  const numero = Number(valor)

  if (!Number.isFinite(numero)) return null

  return Math.min(maximo, Math.max(minimo, numero))
}

const booleano = (valor, porDefecto) => {
  return typeof valor === "boolean" ? valor : porDefecto
}

/**
 * Un centro a medias no sirve: con la latitud sin la longitud el mapa
 * saltaria a un lugar que nadie eligio. O vienen los dos o no viene
 * ninguno.
 */
const normalizarCentro = (centro) => {
  if (!centro || typeof centro !== "object") return null

  const lat = numeroEntre(centro.lat, -90, 90)
  const lng = numeroEntre(centro.lng, -180, 180)

  if (lat === null || lng === null) return null

  return { lat, lng }
}

export const normalizeMapViewState = (state = {}) => {
  const crudo = state && typeof state === "object" ? state : {}

  return {
    mapType: MAP_TYPES.includes(crudo.mapType) ? crudo.mapType : DEFAULT_MAP_TYPE,
    center: normalizarCentro(crudo.center),
    zoom: numeroEntre(crudo.zoom, ZOOM_MINIMO, ZOOM_MAXIMO),
    showGeofences: booleano(crudo.showGeofences, true),
    showKpis: booleano(crudo.showKpis, true),
    showMovementTrails: booleano(crudo.showMovementTrails, false),
  }
}

/**
 * Si dos encuadres son el mismo.
 *
 * Con el zoom y el centro crudos, el mapa publica un centro nuevo con
 * cada pixel de inercia y el boton Guardar se encenderia solo. Se compara
 * redondeado: cinco decimales son poco mas de un metro, mas precision de
 * la que nadie mueve a proposito.
 */
const redondear = (valor) => (valor === null ? null : Number(valor.toFixed(5)))

export const sameMapViewState = (uno, otro) => {
  const primero = normalizeMapViewState(uno)
  const segundo = normalizeMapViewState(otro)

  return (
    primero.mapType === segundo.mapType &&
    primero.zoom === segundo.zoom &&
    primero.showGeofences === segundo.showGeofences &&
    primero.showKpis === segundo.showKpis &&
    primero.showMovementTrails === segundo.showMovementTrails &&
    redondear(primero.center?.lat ?? null) === redondear(segundo.center?.lat ?? null) &&
    redondear(primero.center?.lng ?? null) === redondear(segundo.center?.lng ?? null)
  )
}
