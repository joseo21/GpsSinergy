import L from "leaflet"

import { posicionDeActivo } from "../../../utils/activos/posicionDeActivo.js"
import { colorDeNivel } from "../../../utils/activos/itineraryAlertUtils.js"

/**
 * LA MARCA DE ALERTAS SOBRE EL ÍCONO DEL VEHÍCULO.
 *
 * VA EN SU PROPIA CAPA y no adentro del ícono, y la razón es el camino
 * caliente: los marcadores de la flota tienen caché por firma y dos
 * formas de dibujo --`divIcon` para los que tienen imagen y
 * `circleMarker` para el resto-- y un `circleMarker` no admite una
 * insignia adentro. Meterla ahí obligaría a convertir a todos en
 * `divIcon`, que es la forma cara, para una marca que a lo sumo llevan
 * unos pocos vehículos.
 *
 * Y son pocos POR DISEÑO: la marca muestra lo PENDIENTE, que es lo que
 * alguien mantiene bajo. Si algún día fueran cientos, el problema no
 * sería el dibujo.
 *
 * El color es el del NIVEL MÁS GRAVE del vehículo, no el de la última:
 * un camión con una crítica y dos advertencias se mira antes que uno con
 * tres informativas, y eso tiene que verse sin abrir nada.
 */

/*
 * CUANTO SE CORRE LA MARCA del centro del vehiculo.
 *
 * El icono de un vehiculo mide hasta 44 px, asi que con 13 px la marca
 * caia ADENTRO: se veia, pero el marcador del vehiculo se quedaba con el
 * clic y la marca no se podia apretar. Lo encontro `contador_alertas.mjs`
 * --Playwright dijo «subtree intercepts pointer events»-- y leyendo el
 * codigo no se ve, porque dibujar y poder apretar son dos cosas
 * distintas.
 */
const DESPLAZAMIENTO = [22, -22]

export function createAssetAlertBadges({ layers, alIrAAlertas }) {
  // id del equipo -> su marcador, para poder mover en vez de redibujar.
  let marcas = new Map()

  const limpiar = () => {
    if (layers.alertBadgeLayer) layers.alertBadgeLayer.clearLayers()
    marcas = new Map()
  }

  const icono = (cuantas, nivel) => {
    const texto = cuantas > 9 ? "9+" : String(cuantas)

    return L.divIcon({
      className: "",
      html: `
        <div data-prueba="marca-alerta-vehiculo" style="
          min-width:19px;height:19px;padding:0 4px;border-radius:999px;
          background:${colorDeNivel(nivel)};color:#fff;border:2px solid #ffffff;
          box-shadow:0 4px 12px rgba(15,23,42,0.35);display:flex;
          align-items:center;justify-content:center;font-size:10px;
          font-weight:900;line-height:1;font-family:inherit">${texto}</div>
      `,
      iconSize: [19, 19],
      // EL ANCLA CORRE LA MARCA ARRIBA Y A LA DERECHA del vehículo, que
      // es donde no lo tapa. Leaflet no tiene un desplazamiento propio
      // en el marcador: el ancla es el único lugar donde ponerlo.
      iconAnchor: [9.5 - DESPLAZAMIENTO[0], 9.5 - DESPLAZAMIENTO[1]],
    })
  }

  const posicionDe = posicionDeActivo

  /**
   * Dibuja --o mueve-- la marca de cada vehículo con pendientes.
   *
   * `porEquipo` es un Map de id -> `{ pendientes, nivel }`, tal como lo
   * manda `/api/alertas/resumen`. Se reusa el marcador cuando ya existe:
   * esto corre en cada tanda de telemetría, y borrar y crear cincuenta
   * `divIcon` por segundo se nota.
   */
  const dibujar = (activos = [], porEquipo = new Map()) => {
    if (!layers.alertBadgeLayer) return

    const vistos = new Set()

    for (const activo of activos) {
      const id = String(activo?.dbId ?? activo?.id ?? "").replace(/^asset-/, "")
      const datos = porEquipo.get(id)

      if (!datos || !datos.pendientes) continue

      const posicion = posicionDe(activo)

      if (!posicion) continue

      vistos.add(id)

      const desplazada = L.latLng(posicion)
      const existente = marcas.get(id)

      if (existente && existente.cuantas === datos.pendientes &&
          existente.nivel === datos.nivel) {
        existente.marker.setLatLng(desplazada)
        continue
      }

      if (existente) layers.alertBadgeLayer.removeLayer(existente.marker)

      const marker = L.marker(desplazada, {
        icon: icono(datos.pendientes, datos.nivel),
        // ENCIMA DE TODO, incluido el vehiculo seleccionado (que usa
        // 1000): si queda debajo, el marcador se lleva el clic y la
        // marca se vuelve decorativa.
        zIndexOffset: 1200,
        title: `${datos.pendientes} alerta(s) pendiente(s)`,
      })

      marker.on("click", (evento) => {
        evento?.originalEvent?.stopPropagation?.()
        alIrAAlertas?.(activo)
      })

      marker.addTo(layers.alertBadgeLayer)
      marcas.set(id, { marker, cuantas: datos.pendientes, nivel: datos.nivel })
    }

    // Los que ya no tienen pendientes pierden su marca. Sin esto, cerrar
    // una alerta deja la marca puesta hasta recargar la página -- y la
    // marca es justamente lo que dice que queda algo por hacer.
    for (const [id, marca] of marcas) {
      if (vistos.has(id)) continue

      layers.alertBadgeLayer.removeLayer(marca.marker)
      marcas.delete(id)
    }
  }

  return { dibujar, limpiar }
}
