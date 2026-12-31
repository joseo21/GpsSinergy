/**
 * El dibujo de la ruta a una geocerca sobre el mapa.
 *
 * Esta APARTE de `useRouteToGeofence` por una razon concreta: `leaflet` no se
 * puede importar sin `window`, asi que un composable que lo importe no se
 * puede probar en node. Con el dibujo aca afuera, la maquina de estados
 * --que es donde estan las decisiones-- se prueba con un dibujante de
 * mentira, y esto queda como lo que es: cuatro polilineas y un circulo.
 */

import L from "leaflet"

// VIOLETA Y PUNTEADO (30-12-2026, geofences-5): el naranja era el del
// recorrido del itinerario y el de la marca, y las dos lineas se confundian.
// Para volver: "#ff6600" y sin `dashArray` en la linea principal.
const COLOR = "#7c3aed"
const COLOR_HALO = "#ffffff"

const puntos = (lista) => (Array.isArray(lista) ? lista : [])
  .filter((p) => Number.isFinite(Number(p?.lat)) && Number.isFinite(Number(p?.lng)))
  .map((p) => [Number(p.lat), Number(p.lng)])

export const crearDibujanteDeRuta = (leafletMap) => {
  let capa = null
  let limitesDeRuta = null
  let resalte = null

  const limpiar = () => {
    limitesDeRuta = null
    if (!capa) return

    capa.remove()
    capa = null
  }

  // CENTRAR LA RUTA (30-12-2026, e5493fc2): el boton del destino.
  const centrar = () => {
    const mapa = leafletMap?.value
    if (mapa && limitesDeRuta) mapa.fitBounds(limitesDeRuta, { animate: true })
  }

  // RESALTAR LA GEOCERCA al pasar el cursor por su fila: un contorno violeta
  // encima, sin tocar la capa de geocercas.
  const resaltar = (geocerca) => {
    const mapa = leafletMap?.value
    resalte?.remove()
    resalte = null
    if (!mapa || !geocerca) return
    // En SVG propio (el mapa dibuja en canvas): queda encima y se puede encontrar.
    const estilo = { color: COLOR, weight: 4, opacity: 1, fillOpacity: 0.12, fillColor: COLOR, interactive: false, renderer: L.svg(), className: "ruta-resalte" }
    if (geocerca.type === "circle" && Number.isFinite(Number(geocerca.center?.lat))) {
      resalte = L.circle([Number(geocerca.center.lat), Number(geocerca.center.lng)], { ...estilo, radius: Number(geocerca.radius) || 10 })
    } else if (geocerca.type === "polygon" && puntos(geocerca.coordinates).length >= 3) {
      resalte = L.polygon(puntos(geocerca.coordinates), estilo)
    } else if (geocerca.type === "route" && puntos(geocerca.coordinates).length >= 2) {
      resalte = L.polyline(puntos(geocerca.coordinates), { ...estilo, weight: 6 })
    }
    resalte?.addTo(mapa)
  }

  const dibujar = (ruta) => {
    const mapa = leafletMap?.value

    if (!mapa || !ruta?.points?.length) return

    limpiar()

    const linea = ruta.points.map((p) => [p.lat, p.lng])

    capa = L.layerGroup([
      // El halo blanco debajo: la linea naranja sola se pierde sobre el
      // satelital y sobre las calles amarillas del mapa estandar.
      L.polyline(linea, { color: COLOR_HALO, weight: 8, opacity: 0.9 }),
      L.polyline(linea, { color: COLOR, weight: 4, opacity: 0.95, dashArray: "10 6" }),
      L.circleMarker([ruta.destino.lat, ruta.destino.lng], {
        radius: 7,
        color: COLOR_HALO,
        weight: 3,
        fillColor: COLOR,
        fillOpacity: 1,
      }),
    ])

    /*
     * El tramo entre el icono del vehiculo y la calle donde arranca la ruta,
     * punteado: son hasta 60 m y sin esto la linea parece empezar en la vereda
     * de al lado sin motivo.
     */
    if (ruta.posicionDelVehiculo && ruta.origen) {
      capa.addLayer(
        L.polyline(
          [
            [ruta.posicionDelVehiculo.lat, ruta.posicionDelVehiculo.lng],
            [ruta.origen.lat, ruta.origen.lng],
          ],
          { color: COLOR, weight: 2, dashArray: "4 4", opacity: 0.8 },
        ),
      )
    }

    capa.addTo(mapa)
    limitesDeRuta = L.latLngBounds(linea).pad(0.18)
    mapa.fitBounds(limitesDeRuta, { animate: true })
  }

  return { dibujar, limpiar, centrar, resaltar }
}
