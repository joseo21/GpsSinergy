/**
 * La maquina de estados de "como llegar a una geocerca".
 *
 * Con un dibujante de mentira y un `fetch` de mentira: lo que se revisa es
 * QUE pasa en la pantalla --que se limpia el dibujo al cerrar, que un segundo
 * clic cancela al primero, que cada falla deja un mensaje-- y no como se ve.
 */

import assert from "node:assert/strict"
import test from "node:test"
import { ref } from "vue"

import { useRouteToGeofence } from "./useRouteToGeofence.js"
import { MENSAJES, MOTIVOS } from "../../../utils/activos/rutaAGeocerca.js"

const ACTIVO = {
  id: 7,
  nombre: "Camión 12",
  patente: "JKLM-34",
  lat: -33.4489,
  lng: -70.6693,
  assetType: "truck",
}

const CERCA = {
  id: "cerca",
  name: "Bodega cerca",
  type: "circle",
  center: { lat: -33.46, lng: -70.67 },
  radius: 200,
}
const LEJOS = {
  id: "lejos",
  name: "Patio lejos",
  type: "circle",
  center: { lat: -33.9, lng: -71.2 },
  radius: 200,
}

const dibujanteFalso = () => {
  const eventos = []

  return {
    eventos,
    dibujar: (ruta) => eventos.push({ que: "dibujar", ruta }),
    limpiar: () => eventos.push({ que: "limpiar" }),
  }
}

const respuesta = (cuerpo) => ({ ok: true, status: 200, json: async () => cuerpo })
const nearestOk = (lat, lng) =>
  respuesta({ code: "Ok", waypoints: [{ location: [lng, lat], distance: 10, name: "Av. Siempre Viva" }] })
const routeOk = () =>
  respuesta({
    code: "Ok",
    routes: [
      {
        distance: 18_420,
        duration: 1500,
        geometry: {
          coordinates: [
            [-70.6693, -33.4489],
            [-70.67, -33.46],
          ],
        },
      },
    ],
  })

const conFetch = (respuestas, { demora = 0 } = {}) => {
  const original = globalThis.fetch

  globalThis.fetch = async () => {
    if (demora) await new Promise((listo) => setTimeout(listo, demora))

    const siguiente = respuestas.shift()

    if (!siguiente) throw new Error("fetch de mas")

    return siguiente
  }

  return () => {
    globalThis.fetch = original
  }
}

test("la lista sale ordenada por cercania y con la distancia formateada", () => {
  const panel = useRouteToGeofence({
    dibujante: dibujanteFalso(),
    getGeofences: () => [LEJOS, CERCA],
  })

  panel.abrir(ACTIVO)

  assert.equal(panel.abierto.value, true)
  assert.deepEqual(
    panel.geocercasCercanas.value.map((f) => f.id),
    ["cerca", "lejos"],
    "la mas cercana va primero",
  )
  assert.match(panel.geocercasCercanas.value[0].distancia, /^\d+(,\d+)? (m|km)$/)
  assert.equal(panel.error.value, "")
})

test("sin geocercas, el panel se abre con el mensaje y no con una lista vacia muda", () => {
  const panel = useRouteToGeofence({ dibujante: dibujanteFalso(), getGeofences: () => [] })

  panel.abrir(ACTIVO)

  assert.equal(panel.error.value, MENSAJES[MOTIVOS.SIN_GEOCERCAS])
})

test("un vehiculo sin posicion abre el panel avisando, sin lista de distancias", () => {
  const panel = useRouteToGeofence({
    dibujante: dibujanteFalso(),
    getGeofences: () => [CERCA],
  })

  panel.abrir({ id: 1, lat: null, lng: null })

  assert.equal(panel.error.value, MENSAJES[MOTIVOS.SIN_POSICION])
  assert.equal(panel.geocercasCercanas.value[0].distancia, "", "sin posicion no hay distancia")
})

test("elegir una geocerca dibuja la ruta y arma el resumen con el ajuste por tipo", async () => {
  const dibujante = dibujanteFalso()
  const restaurar = conFetch([nearestOk(-33.4488, -70.6692), nearestOk(-33.459, -70.6705), routeOk()])
  const panel = useRouteToGeofence({ dibujante, getGeofences: () => [CERCA] })

  try {
    panel.abrir(ACTIVO)
    await panel.elegirGeocerca(CERCA)

    assert.equal(panel.error.value, "", "no hubo error")
    assert.equal(panel.calculando.value, false)
    assert.equal(panel.resumen.value.distancia, "18,4 km")
    // 1500 s por 1,3 de camion = 1950 s = 33 min.
    assert.equal(panel.resumen.value.duracion, "33 min")
    assert.equal(panel.resumen.value.geocerca, "Bodega cerca")
    assert.equal(panel.resumen.value.entradaEnCalle, "Av. Siempre Viva")
    assert.ok(
      panel.resumen.value.notas.some((n) => /restricciones de peso/.test(n)),
      "un camion tiene que ver el aviso de peso y altura",
    )
    assert.ok(
      dibujante.eventos.some((e) => e.que === "dibujar"),
      "se dibujo la ruta",
    )
  } finally {
    restaurar()
  }
})

test("cerrar borra el dibujo y el resumen: no queda una ruta huerfana en el mapa", async () => {
  const dibujante = dibujanteFalso()
  const restaurar = conFetch([nearestOk(-33.4488, -70.6692), nearestOk(-33.459, -70.6705), routeOk()])
  const panel = useRouteToGeofence({ dibujante, getGeofences: () => [CERCA] })

  try {
    panel.abrir(ACTIVO)
    await panel.elegirGeocerca(CERCA)

    dibujante.eventos.length = 0
    panel.cerrar()

    assert.equal(panel.abierto.value, false)
    assert.equal(panel.resumen.value, null)
    assert.equal(panel.activo.value, null)
    assert.deepEqual(
      dibujante.eventos.map((e) => e.que),
      ["limpiar"],
      "al cerrar se limpia el dibujo",
    )
  } finally {
    restaurar()
  }
})

test("un segundo clic cancela al primero: gana la geocerca elegida al final", async () => {
  /*
   * La geocerca LEJANA contesta TARDE y la cercana al toque. Sin cancelar,
   * la tanda lenta termina ultima y sobrescribe el resumen y el dibujo con la
   * ruta que el usuario ya dejo de pedir: la pantalla muestra 120 km cuando se
   * eligio la de 18. Por eso la prueba mira el resumen FINAL y no solo cual
   * quedo marcada, que se marca antes de cualquier await y no prueba nada.
   */
  const dibujante = dibujanteFalso()
  const original = globalThis.fetch
  const esLejana = (url) => /-71\.|-33\.9/.test(String(url))

  globalThis.fetch = async (url, opciones = {}) => {
    if (esLejana(url)) await new Promise((listo) => setTimeout(listo, 25))

    // Un fetch real rechaza cuando se aborta la senal; el falso tambien, o la
    // prueba no distinguiria cancelar de no cancelar.
    if (opciones.signal?.aborted) {
      const abortado = new Error("abortado")

      abortado.name = "AbortError"
      throw abortado
    }

    if (/\/route\//.test(String(url))) {
      return respuesta({
        code: "Ok",
        routes: [
          {
            distance: esLejana(url) ? 120_000 : 18_420,
            duration: 1500,
            geometry: {
              coordinates: [
                [-70.6693, -33.4489],
                [-70.67, -33.46],
              ],
            },
          },
        ],
      })
    }

    const [lng, lat] = String(url)
      .split("/driving/")[1]
      .split("?")[0]
      .split(",")
      .map(Number)

    return nearestOk(lat, lng)
  }

  const panel = useRouteToGeofence({ dibujante, getGeofences: () => [CERCA, LEJOS] })

  try {
    panel.abrir(ACTIVO)

    const lenta = panel.elegirGeocerca(LEJOS)
    const rapida = panel.elegirGeocerca(CERCA)

    await Promise.all([lenta, rapida])
    // Un margen para que la tanda cancelada, si sigue viva, alcance a pisar.
    await new Promise((listo) => setTimeout(listo, 60))

    assert.equal(panel.geocercaElegida.value.id, "cerca", "quedo la ultima elegida")
    assert.equal(panel.resumen.value.distancia, "18,4 km", "la tanda cancelada piso el resumen")
    assert.equal(panel.calculando.value, false, "no quedo girando")

    const dibujos = dibujante.eventos.filter((e) => e.que === "dibujar")

    assert.equal(
      dibujos.at(-1).ruta.distanceMeters,
      18_420,
      "el ultimo dibujo tiene que ser el de la geocerca elegida al final",
    )
  } finally {
    globalThis.fetch = original
  }
})

test("una falla de la red deja un mensaje y NO deja el panel calculando para siempre", async () => {
  const dibujante = dibujanteFalso()
  const original = globalThis.fetch

  globalThis.fetch = async () => {
    throw new Error("conexion cortada")
  }

  const panel = useRouteToGeofence({ dibujante, getGeofences: () => [CERCA] })

  try {
    panel.abrir(ACTIVO)
    await panel.elegirGeocerca(CERCA)

    assert.equal(panel.calculando.value, false)
    assert.ok(panel.error.value.length > 25, `mensaje pobre: ${panel.error.value}`)
    assert.equal(panel.resumen.value, null)
    assert.ok(
      !dibujante.eventos.some((e) => e.que === "dibujar"),
      "no se dibuja nada cuando falla",
    )
  } finally {
    globalThis.fetch = original
  }
})

test("la lista se relee del mapa: una geocerca creada con el panel abierto aparece", () => {
  /*
   * Con un `ref`, como llega en el componente: `getGeofences` devuelve
   * `props.geofences`, que es reactivo. Un array pelado no lo es y el
   * `computed` no se enteraria -- eso hace fallar la prueba, no el codigo.
   */
  const geocercas = ref([CERCA])
  const panel = useRouteToGeofence({
    dibujante: dibujanteFalso(),
    getGeofences: () => geocercas.value,
  })

  panel.abrir(ACTIVO)
  assert.equal(panel.geocercasCercanas.value.length, 1)

  geocercas.value = [CERCA, LEJOS]
  assert.equal(panel.geocercasCercanas.value.length, 2, "la lista no quedo congelada al abrir")
})
