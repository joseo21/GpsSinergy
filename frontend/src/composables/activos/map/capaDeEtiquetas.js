/*
 * LA CAPA DE LAS ETIQUETAS DEL MAPA (30-12-2026, funcion 23cb9fbb).
 *
 * Va en SU PROPIA CAPA, como las marcas de alertas: los marcadores tienen cache
 * por firma y dos formas de dibujo, y una etiqueta adentro del icono obligaria
 * a rehacerlos todos. Se dibuja solo para los vehiculos que estan en el mapa
 * como marcador suelto (no los que estan dentro de un grupo) y que caen en la
 * vista; las reglas de cuales entran son `colocarEtiquetas`. Las etiquetas no
 * reciben clics (`interactive: false`): nunca le quitan el clic al vehiculo, a
 * un grupo ni a una marca de alertas.
 */
import L from "leaflet"

import { colocarEtiquetas, estiloDe, tamanoEnPx, textoDeEtiqueta } from "../../../utils/activos/etiquetasDelMapa.js"

const escapar = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c])

const htmlDe = (texto, { px, estilo, elegido }) => {
  const halo = !estilo.fondo
  const css = [
    `font-size:${px}px`, "line-height:1.25", "font-weight:800", "white-space:nowrap", "font-family:inherit",
    `color:${estilo.texto}`,
    halo
      ? "text-shadow:0 0 2px #fff,0 0 2px #fff,0 0 3px #fff,1px 1px 0 #fff,-1px -1px 0 #fff,1px -1px 0 #fff,-1px 1px 0 #fff"
      : `background:${estilo.fondo};border:1px solid ${estilo.borde};border-radius:999px;padding:1px 6px;box-shadow:0 2px 6px rgba(15,23,42,0.18)`,
    elegido ? (halo ? "text-decoration:underline;text-decoration-color:#ff6600;text-decoration-thickness:2px" : "outline:2px solid #ff6600;outline-offset:1px") : "",
  ].filter(Boolean).join(";")
  return `<div data-prueba="etiqueta-vehiculo"${elegido ? ' data-elegida="1"' : ""} style="position:absolute;left:0;top:0;transform:translate(-50%,22px);pointer-events:none;${css}">${escapar(texto)}</div>`
}

export function crearCapaDeEtiquetas({ layers, getMap, marcadoresVisibles, getSelectedId, getPreferencia }) {
  // id -> { marker, firma }
  let puestas = new Map()

  const limpiar = () => {
    layers.etiquetasLayer?.clearLayers()
    puestas = new Map()
  }

  const dibujar = () => {
    const map = getMap()
    const capa = layers.etiquetasLayer
    if (!map || !capa) return
    const pref = getPreferencia()
    if (!pref.mostrar) { limpiar(); return }
    const px = tamanoEnPx(pref.tamano)
    const estilo = estiloDe(pref.estilo)
    const zoom = map.getZoom()
    const limites = map.getBounds().pad(0.05)
    const elegido = String(getSelectedId?.() ?? "")

    const individuales = new Set()
    const items = []
    for (const { id, marker, activo } of marcadoresVisibles()) {
      individuales.add(marker)
      const latlng = marker.getLatLng?.()
      if (!latlng || !limites.contains(latlng)) continue
      items.push({ id, latlng, punto: map.latLngToContainerPoint(latlng), texto: textoDeEtiqueta(activo, pref.que), elegido: id === elegido })
    }
    // Lo que no se puede tapar: los grupos (numero) y las marcas de alertas.
    const obstaculos = []
    layers.markerLayer?.eachLayer((l) => {
      if (individuales.has(l) || !l.getLatLng) return
      const pt = map.latLngToContainerPoint(l.getLatLng())
      obstaculos.push({ x: pt.x - 22, y: pt.y - 22, ancho: 44, alto: 44 })
    })
    layers.alertBadgeLayer?.eachLayer((l) => {
      if (!l.getLatLng) return
      const pt = map.latLngToContainerPoint(l.getLatLng())
      obstaculos.push({ x: pt.x + 12, y: pt.y - 32, ancho: 22, alto: 22 })
    })

    const elegidas = colocarEtiquetas(items, { px, zoom, obstaculos })
    const siguen = new Set()
    for (const it of elegidas) {
      siguen.add(it.id)
      const firma = `${it.texto}|${px}|${estilo.id}|${it.elegido ? 1 : 0}`
      const ya = puestas.get(it.id)
      if (ya && ya.firma === firma) { ya.marker.setLatLng(it.latlng); continue }
      if (ya) capa.removeLayer(ya.marker)
      const marker = L.marker(it.latlng, {
        icon: L.divIcon({ className: "", html: htmlDe(it.texto, { px, estilo, elegido: it.elegido }), iconSize: [0, 0], iconAnchor: [0, 0] }),
        interactive: false,
        keyboard: false,
        // Debajo del vehiculo elegido (1000) y de las marcas de alertas (1200).
        zIndexOffset: it.elegido ? 950 : 900,
      }).addTo(capa)
      puestas.set(it.id, { marker, firma })
    }
    for (const [id, p] of puestas) {
      if (siguen.has(id)) continue
      capa.removeLayer(p.marker)
      puestas.delete(id)
    }
  }

  return { dibujar, limpiar }
}
