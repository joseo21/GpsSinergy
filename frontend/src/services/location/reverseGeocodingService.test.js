import assert from "node:assert/strict"
import test from "node:test"

import {
  isResolvableAddressPlaceholder,
  resolveReverseGeocodedSources,
  shouldResolveReverseGeocode,
} from "./reverseGeocodingService.js"

test("coordinate fallback addresses remain eligible for reverse geocoding", () => {
  assert.equal(isResolvableAddressPlaceholder("Coordenadas -33.4480, -70.6702"), true)
  assert.equal(isResolvableAddressPlaceholder("-33.4480, -70.6702"), true)
  assert.equal(
    shouldResolveReverseGeocode({
      direccion: "Coordenadas -33.4480, -70.6702",
      lat: -33.448,
      lng: -70.6702,
    }),
    true,
  )
})

test("real addresses are not reprocessed by reverse geocoding", () => {
  assert.equal(isResolvableAddressPlaceholder("Av. Providencia, Santiago"), false)
  assert.equal(
    shouldResolveReverseGeocode({
      direccion: "Av. Providencia, Santiago",
      lat: -33.426,
      lng: -70.617,
    }),
    false,
  )
})

test("reverse geocoding can be disabled without mutating source rows", async () => {
  const rows = [
    {
      id: "row-1",
      direccion: "Coordenadas -33.4480, -70.6702",
      lat: -33.448,
      lng: -70.6702,
    },
  ]

  const resolvedRows = await resolveReverseGeocodedSources(rows, {
    enabled: false,
  })

  assert.equal(resolvedRows, rows)
  assert.equal(resolvedRows[0].direccion, "Coordenadas -33.4480, -70.6702")
  assert.equal(resolvedRows[0].resolvedAddress, undefined)
})

test("reverse geocoding export limit controls missing address fetches", async () => {
  const originalWindow = globalThis.window
  const originalFetch = globalThis.fetch
  const storageValues = new Map()
  let fetchCalls = 0

  globalThis.window = {
    setTimeout: globalThis.setTimeout,
    location: {
      origin: "http://localhost",
    },
    localStorage: {
      getItem: (key) => storageValues.get(key) || null,
      setItem: (key, value) => {
        storageValues.set(key, value)
      },
      removeItem: (key) => {
        storageValues.delete(key)
      },
    },
  }
  let lookupCalls = 0

  globalThis.fetch = async (url) => {
    /*
     * El cache compartido se consulta UNA vez por lote, antes de salir al
     * proveedor. Se cuenta aparte: lo que el limite controla son los
     * pedidos al proveedor, que son los caros -- uno por segundo -- y no
     * esta consulta, que es una sola por muchas coordenadas.
     */
    if (String(url).includes("/api/geocode/")) {
      // El alta va aparte y sin esperar: guardar es un favor para el
      // proximo, no algo de lo que dependa esta pantalla, asi que
      // contarla haria la prueba dependiente de cuando termine.
      if (String(url).includes("/lookup")) lookupCalls += 1

      return { ok: true, status: 204, json: async () => ({}) }
    }

    fetchCalls += 1

    return {
      ok: true,
      json: async () => ({
        address: {
          road: `Calle ${fetchCalls}`,
          city: "Santiago",
          state: "RM",
        },
      }),
    }
  }

  try {
    const resolvedRows = await resolveReverseGeocodedSources(
      [
        {
          id: "row-1",
          values: {
            address: "Sin direccion",
          },
          lat: -33.4481,
          lng: -70.6701,
        },
        {
          id: "row-2",
          values: {
            address: "Sin direccion",
          },
          lat: -33.4492,
          lng: -70.6703,
        },
      ],
      {
        limit: 1,
        resolveAddresses: true,
      },
    )

    assert.equal(fetchCalls, 1)
    // Una sola consulta al cache para las dos coordenadas, no una por fila.
    assert.equal(lookupCalls, 1)
    assert.equal(resolvedRows[0].values.address, "Calle 1, Santiago, RM")
    assert.equal(resolvedRows[1].values.address, "Coordenadas -33.4492, -70.6703")
  } finally {
    if (originalWindow === undefined) {
      delete globalThis.window
    } else {
      globalThis.window = originalWindow
    }

    if (originalFetch === undefined) {
      delete globalThis.fetch
    } else {
      globalThis.fetch = originalFetch
    }
  }
})

test("route trip endpoints can be resolved from their own coordinates", async () => {
  const rows = [
    {
      id: "trip-row-1",
      values: {
        tripOrigin: "-33.448900, -70.669300",
        tripDestination: "Sin direccion",
      },
      routeTrip: {
        points: [
          {
            lat: -33.4489,
            lng: -70.6693,
          },
          {
            lat: -33.4295,
            lng: -70.625,
          },
        ],
      },
    },
  ]

  const resolvedRows = await resolveReverseGeocodedSources(rows, {
    fetchMissing: false,
    resolveAddresses: false,
    resolveTripEndpoints: true,
  })

  assert.equal(resolvedRows[0].values.tripOrigin, "Coordenadas -33.4489, -70.6693")
  assert.equal(resolvedRows[0].values.tripDestination, "Coordenadas -33.4295, -70.6250")
  assert.equal(resolvedRows[0].routeTrip.startAddress, "Coordenadas -33.4489, -70.6693")
  assert.equal(resolvedRows[0].routeTrip.endAddress, "Coordenadas -33.4295, -70.6250")
  assert.equal(resolvedRows[0].address, undefined)
})

test("lo que el cache compartido ya tiene no vuelve a pedirse al proveedor", async () => {
  /*
   * Es el punto del cache: dos personas mirando la misma flota resolvian
   * las mismas coordenadas dos veces, a un pedido por segundo contra
   * Nominatim publico. Con el cache, la segunda no sale a la red.
   */
  const originalWindow = globalThis.window
  const originalFetch = globalThis.fetch
  const storageValues = new Map()
  let proveedorCalls = 0
  let lookupCalls = 0
  let prioridadPedida = null

  globalThis.window = {
    setTimeout: globalThis.setTimeout,
    location: { origin: "http://localhost" },
    localStorage: {
      getItem: (key) => storageValues.get(key) || null,
      setItem: (key, value) => storageValues.set(key, value),
      removeItem: (key) => storageValues.delete(key),
    },
  }

  globalThis.fetch = async (url, opciones) => {
    if (String(url).includes("/api/geocode/lookup")) {
      lookupCalls += 1
      prioridadPedida = JSON.parse(String(opciones?.body || "{}")).priority

      // El cache responde con la clave del SERVIDOR: la coordenada por
      // diez mil, redondeada. Si el frontend no la tradujera a su propia
      // clave, la sembraria mal y saldria a pedir igual.
      return {
        ok: true,
        status: 200,
        json: async () => ({ "-339999,-709999": "Avenida cacheada 123" }),
      }
    }

    if (String(url).includes("/api/geocode/")) {
      return { ok: true, status: 204, json: async () => ({}) }
    }

    proveedorCalls += 1

    return {
      ok: true,
      json: async () => ({ address: { road: "No deberia pedirse" } }),
    }
  }

  try {
    const filas = await resolveReverseGeocodedSources(
      // Coordenada propia: el cache en memoria del modulo sobrevive entre
      // pruebas, y reusar una ya resuelta haria pasar esta por el motivo
      // equivocado.
      [{ id: "r1", values: { address: "Sin direccion" }, lat: -33.9999, lng: -70.9999 }],
      { limit: 10, resolveAddresses: true },
    )

    assert.equal(lookupCalls, 1)
    /*
     * Lo que sale de una pantalla abierta va como urgente: el servidor
     * encola lo que falte con esa prioridad y se adelanta al relleno de
     * fondo. A una consulta por segundo, un barrido historico taparia
     * por horas al que esta esperando su informe.
     */
    assert.equal(prioridadPedida, "urgent")
    assert.equal(proveedorCalls, 0, "salio al proveedor teniendo la direccion en cache")
    assert.equal(filas[0].values.address, "Avenida cacheada 123")
  } finally {
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow

    globalThis.fetch = originalFetch
  }
})
