/**
 * "Como llegar a una geocerca": el estado de la pantalla.
 *
 * Cuatro piezas separadas a proposito:
 *
 *   - `utils/activos/rutaAGeocerca.js` cuenta (sin red, sin mapa);
 *   - `services/routing/geofenceRouteService.js` consulta el proxy;
 *   - `routeToGeofenceLayer.js` lo pone sobre el mapa;
 *   - esto decide QUE pasa: cuando se abre, que se muestra, que se cancela.
 *
 * El dibujante entra por parametro. No es inyeccion por gusto: `leaflet` no
 * carga sin `window`, y con el import adentro esta maquina de estados no se
 * podria probar.
 */

import { computed, ref } from "vue"

import { calcularRutaAGeocerca } from "../../../services/routing/geofenceRouteService.js"
import {
  MENSAJES,
  MOTIVOS,
  formatearDistancia,
  ordenarGeocercasPorCercania,
  posicionDelVehiculo,
  resumenDeRuta,
} from "../../../utils/activos/rutaAGeocerca.js"

export function useRouteToGeofence({ dibujante, getGeofences }) {
  const abierto = ref(false)
  const activo = ref(null)
  const geocercaElegida = ref(null)
  const calculando = ref(false)
  const error = ref("")
  const resumen = ref(null)

  let peticion = null

  const vehiculo = computed(() => (activo.value ? posicionDelVehiculo(activo.value) : null))

  /**
   * La lista que se muestra: geocercas ordenadas por cercania en linea recta,
   * con la distancia ya formateada.
   *
   * Sin posicion del vehiculo se ordena igual pero sin distancia: el usuario
   * ve la lista y el mensaje de por que no se puede rutear, en vez de un menu
   * vacio sin explicacion.
   */
  const geocercasCercanas = computed(() => {
    const geocercas = getGeofences?.() || []

    return ordenarGeocercasPorCercania(geocercas, vehiculo.value).map((fila) => ({
      geocerca: fila.geocerca,
      id: fila.geocerca.id,
      nombre: fila.geocerca.name || "Geocerca sin nombre",
      grupo: fila.geocerca.groupName || "",
      tipo: fila.geocerca.type || "",
      metros: Number.isFinite(fila.metros) ? fila.metros : null,
      distancia: Number.isFinite(fila.metros) ? formatearDistancia(fila.metros) : "",
    }))
  })

  const limpiarDibujo = () => dibujante?.limpiar?.()
  const dibujar = (ruta) => dibujante?.dibujar?.(ruta)

  const abrir = (activoDelMenu) => {
    activo.value = activoDelMenu || null
    geocercaElegida.value = null
    resumen.value = null
    error.value = ""
    abierto.value = true

    if (!vehiculo.value) {
      error.value = MENSAJES[MOTIVOS.SIN_POSICION]
      return
    }

    if (!geocercasCercanas.value.length) {
      error.value = MENSAJES[MOTIVOS.SIN_GEOCERCAS]
    }
  }

  const cerrar = () => {
    peticion?.abort()
    peticion = null
    abierto.value = false
    activo.value = null
    geocercaElegida.value = null
    resumen.value = null
    error.value = ""
    calculando.value = false
    limpiarDibujo()
    dibujante?.resaltar?.(null)
  }

  const centrarRuta = () => dibujante?.centrar?.()
  const resaltarGeocerca = (geocerca) => dibujante?.resaltar?.(geocerca || null)

  const elegirGeocerca = async (geocerca) => {
    if (!geocerca) return

    // Un clic nuevo cancela el anterior: sin esto, dos clics seguidos dejan
    // dibujada la ruta que termine ultima, que no es la que el usuario eligio.
    peticion?.abort()
    peticion = new AbortController()

    const mia = peticion

    geocercaElegida.value = geocerca
    resumen.value = null
    error.value = ""
    calculando.value = true
    limpiarDibujo()

    try {
      const ruta = await calcularRutaAGeocerca({
        activo: activo.value,
        geocerca,
        signal: mia.signal,
      })

      if (mia.signal.aborted) return

      resumen.value = {
        ...resumenDeRuta({
          distanceMeters: ruta.distanceMeters,
          durationSeconds: ruta.durationSeconds,
          assetType: activo.value?.assetType,
        }),
        geocerca: geocerca.name || "",
        entradaEnCalle: ruta.destino.nombre || "",
      }

      dibujar(ruta)
    } catch (fallo) {
      if (fallo?.name === "AbortError") return

      error.value = fallo?.message || MENSAJES[MOTIVOS.SIN_RUTA]
    } finally {
      if (mia === peticion) calculando.value = false
    }
  }

  return {
    abierto,
    activo,
    geocercaElegida,
    geocercasCercanas,
    calculando,
    error,
    resumen,
    abrir,
    cerrar,
    elegirGeocerca,
    centrarRuta,
    resaltarGeocerca,
  }
}
