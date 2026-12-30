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

export const crearDibujanteDeRuta = (leafletMap) => {
  let capa = null

  const limpiar = () => {
    if (!capa) return

    capa.remove()
    capa = null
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
    mapa.fitBounds(L.latLngBounds(linea).pad(0.18), { animate: true })
  }

  return { dibujar, limpiar }
}
