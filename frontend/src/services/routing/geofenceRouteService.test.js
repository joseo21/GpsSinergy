/**
 * Pruebas de "como llegar a una geocerca" contra un `fetch` de mentira.
 *
 * Se revisa QUE se pide y en que orden, no solo el resultado: el orden es lo
 * que evita gastar una consulta por cada punto de borde de un circulo.
 */

import assert from "node:assert/strict"
import test from "node:test"

import { calcularRutaAGeocerca, errorDeRuta } from "./geofenceRouteService.js"
import { MENSAJES, MOTIVOS } from "../../utils/activos/rutaAGeocerca.js"

const ACTIVO = { id: 7, lat: -33.4489, lng: -70.6693, assetType: "car" }

const GEOCERCA_CIRCULO = {
  id: "g1",
  name: "Bodega Maipú",
  type: "circle",
  center: { lat: -33.51, lng: -70.76 },
  radius: 300,
}

const respuesta = (cuerpo, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => cuerpo,
})

const nearestOk = (lat, lng, distancia = 12) =>
  respuesta({ code: "Ok", waypoints: [{ location: [lng, lat], distance: distancia, name: "Calle" }] })

const nearestLejos = () =>
  respuesta({ code: "Ok", waypoints: [{ location: [-70.9, -33.9], distance: 5000, name: "" }] })

const routeOk = (metros = 18_420, segundos = 1500) =>
  respuesta({
    code: "Ok",
    routes: [
      {
        distance: metros,
        duration: segundos,
        geometry: {
          coordinates: [
            [-70.6693, -33.4489],
            [-70.72, -33.48],
            [-70.76, -33.51],
          ],
        },
      },
    ],
  })

/** Instala un `fetch` que va devolviendo la lista y anota cada URL pedida. */
const conFetch = (respuestas) => {
  const pedidos = []
  const original = globalThis.fetch

  globalThis.fetch = async (url) => {
    pedidos.push(String(url))

    const siguiente = respuestas.shift()

    if (!siguiente) throw new Error(`fetch de mas: ${url}`)

    return typeof siguiente === "function" ? siguiente() : siguiente
  }

  return {
    pedidos,
    restaurar: () => {
      globalThis.fetch = original
    },
  }
}

test("una ruta que sale bien: ancla vehiculo, ancla entrada y pide la ruta", async () => {
  const fake = conFetch([nearestOk(-33.4488, -70.6692), nearestOk(-33.5095, -70.7588), routeOk()])

  try {
    const ruta = await calcularRutaAGeocerca({ activo: ACTIVO, geocerca: GEOCERCA_CIRCULO })

    assert.equal(fake.pedidos.length, 3, "tres consultas: vehiculo, entrada y ruta")
    assert.match(fake.pedidos[0], /\/api\/rutas\/nearest\/v1\/driving\//)
    assert.match(fake.pedidos[1], /\/api\/rutas\/nearest\/v1\/driving\//)
    assert.match(fake.pedidos[2], /\/api\/rutas\/route\/v1\/driving\//)
    assert.equal(ruta.distanceMeters, 18_420)
    assert.equal(ruta.durationSeconds, 1500)
    assert.ok(ruta.points.length >= 2, "la linea tiene geometria")
    assert.deepEqual(ruta.posicionDelVehiculo, { lat: -33.4489, lng: -70.6693 })
    assert.equal(ruta.destino.lat, -33.5095, "el destino es el punto anclado a la calle")
  } finally {
    fake.restaurar()
  }
})

test("no se le pega a OSRM publico: todo sale por el proxy", async () => {
  const fake = conFetch([nearestOk(-33.4488, -70.6692), nearestOk(-33.5095, -70.7588), routeOk()])

  try {
    await calcularRutaAGeocerca({ activo: ACTIVO, geocerca: GEOCERCA_CIRCULO })

    for (const pedido of fake.pedidos) {
      assert.ok(!/router\.project-osrm\.org/.test(pedido), `consulta directa a OSRM: ${pedido}`)
      assert.match(pedido, /\/api\/rutas\//)
    }
  } finally {
    fake.restaurar()
  }
})

test("un vehiculo sin posicion valida no gasta ninguna consulta", async () => {
  const fake = conFetch([])

  try {
    await assert.rejects(
      () => calcularRutaAGeocerca({ activo: { id: 1, lat: null, lng: null }, geocerca: GEOCERCA_CIRCULO }),
      (error) => {
        assert.equal(error.motivo, MOTIVOS.SIN_POSICION)
        assert.equal(error.message, MENSAJES[MOTIVOS.SIN_POSICION])
        return true
      },
    )

    assert.equal(fake.pedidos.length, 0, "no se consulto nada")
  } finally {
    fake.restaurar()
  }
})

test("un vehiculo lejos de toda calle lo dice con su motivo, sin probar destinos", async () => {
  const fake = conFetch([nearestLejos()])

  try {
    await assert.rejects(
      () => calcularRutaAGeocerca({ activo: ACTIVO, geocerca: GEOCERCA_CIRCULO }),
      (error) => {
        assert.equal(error.motivo, MOTIVOS.VEHICULO_LEJOS)
        return true
      },
    )

    assert.equal(fake.pedidos.length, 1, "corto en la primera consulta")
  } finally {
    fake.restaurar()
  }
})

test("si ningun punto de la geocerca da a una calle, es SIN_RUTA y se probaron todos", async () => {
  const fake = conFetch([
    nearestOk(-33.4488, -70.6692),
    nearestLejos(),
    nearestLejos(),
    nearestLejos(),
    nearestLejos(),
  ])

  try {
    await assert.rejects(
      () => calcularRutaAGeocerca({ activo: ACTIVO, geocerca: GEOCERCA_CIRCULO }),
      (error) => {
        assert.equal(error.motivo, MOTIVOS.SIN_RUTA)
        return true
      },
    )

    assert.equal(fake.pedidos.length, 5, "el vehiculo y los cuatro destinos del tope")
  } finally {
    fake.restaurar()
  }
})

test("el tope de destinos acota las consultas: un circulo no dispara diecisiete", async () => {
  const fake = conFetch([
    nearestOk(-33.4488, -70.6692),
    nearestLejos(),
    nearestOk(-33.5095, -70.7588),
    routeOk(),
  ])

  try {
    await calcularRutaAGeocerca({ activo: ACTIVO, geocerca: GEOCERCA_CIRCULO })

    assert.ok(fake.pedidos.length <= 6, `demasiadas consultas: ${fake.pedidos.length}`)
  } finally {
    fake.restaurar()
  }
})

test("el servidor de rutas caido se informa como SIN_RUTA, no como pantalla en blanco", async () => {
  const fake = conFetch([
    nearestOk(-33.4488, -70.6692),
    nearestOk(-33.5095, -70.7588),
    respuesta({ message: "no disponible" }, 503),
  ])

  try {
    await assert.rejects(
      () => calcularRutaAGeocerca({ activo: ACTIVO, geocerca: GEOCERCA_CIRCULO }),
      (error) => {
        assert.equal(error.motivo, MOTIVOS.SIN_RUTA)
        assert.ok(error.message.length > 20, "el mensaje explica algo")
        return true
      },
    )
  } finally {
    fake.restaurar()
  }
})

test("un aborto sube como aborto y no se disfraza de falla de ruta", async () => {
  const original = globalThis.fetch

  globalThis.fetch = async () => {
    const error = new Error("abortado")

    error.name = "AbortError"
    throw error
  }

  try {
    await assert.rejects(
      () => calcularRutaAGeocerca({ activo: ACTIVO, geocerca: GEOCERCA_CIRCULO }),
      (error) => {
        assert.equal(error.name, "AbortError")
        assert.equal(error.motivo, undefined, "un aborto no tiene motivo de ruta")
        return true
      },
    )
  } finally {
    globalThis.fetch = original
  }
})

test("una geocerca de poligono rutea a un lado, no al centro", async () => {
  const poligono = {
    id: "g2",
    name: "Patio Renca",
    type: "polygon",
    coordinates: [
      { lat: -33.4, lng: -70.7 },
      { lat: -33.4, lng: -70.69 },
      { lat: -33.41, lng: -70.69 },
      { lat: -33.41, lng: -70.7 },
    ],
  }
  const fake = conFetch([nearestOk(-33.4488, -70.6692), nearestOk(-33.4, -70.69), routeOk(5000, 600)])

  try {
    const ruta = await calcularRutaAGeocerca({ activo: ACTIVO, geocerca: poligono })

    assert.equal(ruta.destino.lat, -33.4)
    const centro = "-70.695"
    assert.ok(!fake.pedidos[1].includes(centro), "el primer destino probado no es el centro")
  } finally {
    fake.restaurar()
  }
})

test("errorDeRuta siempre trae un mensaje en castellano y el motivo", () => {
  for (const motivo of Object.values(MOTIVOS)) {
    const error = errorDeRuta(motivo)

    assert.equal(error.motivo, motivo)
    assert.equal(error.message, MENSAJES[motivo])
    assert.ok(error.message.length > 25, `mensaje demasiado corto para ${motivo}`)
  }
})
