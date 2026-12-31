/*
 * EL NOMBRE DEL VEHICULO EN EL MAPA (30-12-2026, funcion 23cb9fbb): las reglas
 * puras, sin Leaflet, para probarlas en node.
 *
 *   que         «nombre», «patente» (si no tiene, el nombre) o «nombre y
 *               velocidad» (sin velocidad de ahora si esta offline)
 *   tamano      chica 10 px, mediana 12 px, grande 14 px
 *   estilo      cuatro combinaciones de texto y fondo con buen contraste
 *               sobre calles, areas verdes y agua
 *   no se       se colocan de a una, el elegido primero, y la que choca con
 *   enciman     una ya puesta, con un grupo o con una marca de alertas se
 *               oculta
 *   con poco    debajo de ZOOM_MINIMO (vista de pais o region) solo queda la
 *   zoom        del elegido
 */
import { nombreDeVehiculo, patenteDeVehiculo } from "./nombreDeVehiculo.js"
import { estaOffline } from "./velocidadVigente.js"

export const ZOOM_MINIMO = 10
export const PREFERENCIA_POR_DEFECTO = { mostrar: true, que: "nombre", tamano: "mediana", estilo: "clara" }
export const QUE = [
  { id: "nombre", rotulo: "Nombre" },
  { id: "patente", rotulo: "Patente" },
  { id: "nombre-velocidad", rotulo: "Nombre y velocidad" },
]
export const TAMANOS = [
  { id: "chica", rotulo: "Pequeño", px: 10 },
  { id: "mediana", rotulo: "Mediano", px: 12 },
  { id: "grande", rotulo: "Grande", px: 14 },
]
export const ESTILOS = [
  { id: "clara", rotulo: "Pastilla clara", texto: "#102372", fondo: "rgba(255,255,255,0.92)", borde: "#c7d2e3" },
  { id: "oscura", rotulo: "Pastilla oscura", texto: "#ffffff", fondo: "rgba(16,35,114,0.9)", borde: "#0b1850" },
  { id: "naranja", rotulo: "Pastilla naranja", texto: "#ffffff", fondo: "rgba(194,65,12,0.92)", borde: "#9a3412" },
  { id: "halo", rotulo: "Texto con halo", texto: "#0f172a", fondo: "", borde: "" },
]
const de = (lista, id, porDefecto) => lista.find((x) => x.id === id) || lista.find((x) => x.id === porDefecto) || lista[0]

/** La preferencia guardada, completada y validada. */
export const preferenciaValida = (p) => ({
  mostrar: p?.mostrar !== false,
  que: de(QUE, p?.que, PREFERENCIA_POR_DEFECTO.que).id,
  tamano: de(TAMANOS, p?.tamano, PREFERENCIA_POR_DEFECTO.tamano).id,
  estilo: de(ESTILOS, p?.estilo, PREFERENCIA_POR_DEFECTO.estilo).id,
})

export const textoDeEtiqueta = (activo, que = "nombre") => {
  const nombre = nombreDeVehiculo(activo)
  if (que === "patente") return patenteDeVehiculo(activo) || nombre
  if (que === "nombre-velocidad") {
    const v = Number(activo?.speed ?? activo?.velocidad)
    return estaOffline(activo) || !Number.isFinite(v) ? nombre : `${nombre} · ${Math.round(v).toLocaleString("es-CL")} km/h`
  }
  return nombre
}

export const tamanoEnPx = (id) => de(TAMANOS, id, PREFERENCIA_POR_DEFECTO.tamano).px
export const estiloDe = (id) => de(ESTILOS, id, PREFERENCIA_POR_DEFECTO.estilo)

/** El rectangulo (en pixeles de la pantalla) que ocupa una etiqueta bajo su punto. */
export const cajaDeEtiqueta = ({ x, y }, texto, px, separacion = 22) => {
  const ancho = Math.ceil(String(texto).length * px * 0.58) + 12
  const alto = Math.ceil(px * 1.5) + 4
  return { x: x - ancho / 2, y: y + separacion, ancho, alto }
}

const chocan = (a, b) => a.x < b.x + b.ancho && b.x < a.x + a.ancho && a.y < b.y + b.alto && b.y < a.y + a.alto

/**
 * Cuales se muestran. `items`: [{ id, punto: {x, y}, texto, elegido }].
 * `obstaculos`: cajas que no se pueden tapar (grupos, marcas de alertas).
 */
export const colocarEtiquetas = (items, { px = 12, zoom = 99, obstaculos = [] } = {}) => {
  const puestas = []
  const ordenados = [...items].sort((a, b) => Number(Boolean(b.elegido)) - Number(Boolean(a.elegido)))
  for (const it of ordenados) {
    if (!it.texto) continue
    if (!it.elegido && zoom < ZOOM_MINIMO) continue
    const caja = cajaDeEtiqueta(it.punto, it.texto, px)
    if (!it.elegido && (puestas.some((p) => chocan(p.caja, caja)) || obstaculos.some((o) => chocan(o, caja)))) continue
    puestas.push({ ...it, caja })
  }
  return puestas
}
