import L from "leaflet"

import { posicionDeActivo } from "../../../utils/activos/posicionDeActivo.js"
import { colorDeNivel } from "../../../utils/activos/itineraryAlertUtils.js"
import { rotuloDeNivel } from "../../../utils/alertas/alertaTextos.js"
import { formatearFechaHoraCorta } from "../../../utils/formatoHora.js"

/*
 * EL RESUMEN AL TOCAR LA MARCA (23-12-2026, pendiente «map-0»). Antes llevaba
 * directo a la Bandeja; ahora abre, sobre el mapa, cuantas pendientes tiene,
 * la mas grave y las ultimas tres, con «Ver en la Bandeja» para seguir. Se
 * arma con nodos y textContent: nunca HTML con datos.
 */
const nodo = (tag, clase, texto) => {
  const el = document.createElement(tag)
  if (clase) el.className = clase
  if (texto !== undefined) el.textContent = texto
  return el
}
const pedirPorDefecto = async (activo) => {
  const [{ traerAlertas }, { empresaActiva }] = await Promise.all([
    import("../../../services/alertas/alertasService.js"),
    import("../../../services/reports/empresaActiva.js"),
  ])
  const equipo = String(activo?.dbId ?? activo?.id ?? "").replace(/^asset-/, "")
  return (await traerAlertas({ empresaId: empresaActiva(), equipo, estado: "pendientes", limite: 3 })) || []
}
export const armarResumenDeAlertas = ({ activo, datos, alVer }) => {
  const caja = nodo("div", "resumen-alertas")
  caja.dataset.prueba = "resumen-alertas"
  caja.style.cssText = "min-width:210px;max-width:250px;font:12px/1.45 inherit;color:#172033"
  const nombre = activo?.patente || activo?.name || activo?.nombre || "Vehículo"
  const titulo = nodo("p", "", `${datos.pendientes} ${datos.pendientes === 1 ? "alerta pendiente" : "alertas pendientes"} · ${nombre}`)
  titulo.style.cssText = "margin:0;font-weight:800;color:#102372"
  const nivel = nodo("p", "", `La más grave: ${rotuloDeNivel(datos.nivel)}`)
  nivel.style.cssText = `margin:2px 0 6px;font-weight:700;color:${colorDeNivel(datos.nivel)}`
  const lista = nodo("ul", "")
  lista.style.cssText = "margin:0 0 8px;padding:0;list-style:none"
  lista.append(nodo("li", "", "Cargando las últimas…"))
  const boton = nodo("button", "", "Ver en la Bandeja")
  boton.type = "button"
  boton.dataset.prueba = "resumen-alertas-ver"
  boton.style.cssText = "width:100%;height:30px;border:0;border-radius:6px;background:#102372;color:#fff;font-weight:800;cursor:pointer"
  boton.addEventListener("click", (e) => { e.stopPropagation(); alVer?.() })
  caja.append(titulo, nivel, lista, boton)
  const llenar = (alertas) => {
    lista.replaceChildren()
    if (!alertas.length) { lista.append(nodo("li", "", "Sin detalle disponible.")); return }
    for (const a of alertas.slice(0, 3)) {
      const li = nodo("li", "", `${a.reglaNombre || "Alerta"} · ${formatearFechaHoraCorta(a.inicio, "")}`)
      li.style.cssText = "padding:2px 0;border-top:1px solid #edf1f5"
      lista.append(li)
    }
  }
  return { caja, llenar }
}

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

export function createAssetAlertBadges({ layers, alIrAAlertas, pedirResumen = pedirPorDefecto }) {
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
        const { caja, llenar } = armarResumenDeAlertas({ activo, datos, alVer: () => {
          marker.closePopup()
          alIrAAlertas?.(activo)
        } })
        marker.unbindPopup()
        marker.bindPopup(caja, { maxWidth: 270, autoPan: true }).openPopup()
        Promise.resolve(pedirResumen(activo)).then((lista) => llenar(Array.isArray(lista) ? lista : [])).catch(() => llenar([]))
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
