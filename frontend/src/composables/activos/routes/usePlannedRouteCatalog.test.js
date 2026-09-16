import assert from "node:assert/strict"
import test from "node:test"
import { nextTick, ref } from "vue"

import {
  createEmptyPlannedRoute,
  createPlannedRouteFromPoints,
  usePlannedRouteCatalog,
} from "./usePlannedRouteCatalog.js"
import {
  ROUTE_PLAN_STORAGE_KEY,
  resetPlannedRoutesServiceForTest,
} from "../../../services/activos/apiPlannedRoutesAdapter.js"

/**
 * Las rutas esperadas viven en la base, asi que la prueba levanta un
 * servidor de mentira en vez de un localStorage de mentira. Es la unica
 * forma de que siga valiendo despues de la mudanza.
 */
const crearServidorFalso = ({ rutas = [] } = {}) => {
  const estado = { rutas: [...rutas], llamadas: [] }

  const responder = (cuerpo, status = 200) => ({
    ok: status < 400,
    status,
    json: async () => cuerpo,
    text: async () => JSON.stringify(cuerpo),
  })

  const empresaDe = (ruta) => new URL(ruta, "http://x").searchParams.get("companyId") || ""
  const idDe = (ruta) => decodeURIComponent(new URL(ruta, "http://x").pathname.split("/").pop())

  globalThis.fetch = async (ruta, opciones = {}) => {
    const metodo = opciones.method || "GET"
    const cuerpo = opciones.body ? JSON.parse(opciones.body) : null
    const camino = new URL(ruta, "http://x").pathname

    estado.llamadas.push(`${metodo} ${camino}`)

    if (camino === "/api/planned-routes" && metodo === "GET") {
      const empresa = empresaDe(ruta)

      return responder(
        empresa
          ? estado.rutas.filter((r) => !r.companyId || r.companyId === empresa)
          : estado.rutas,
      )
    }

    if (camino.startsWith("/api/planned-routes/") && metodo === "PUT") {
      const id = idDe(ruta)
      // El servidor no devuelve el recorrido real: sale de la telemetria.
      const guardada = { ...cuerpo, id, actualPoints: [] }
      const previa = estado.rutas.findIndex((r) => r.id === id)

      if (previa >= 0) estado.rutas[previa] = guardada
      else estado.rutas = [guardada, ...estado.rutas]

      return responder(guardada)
    }

    if (camino.startsWith("/api/planned-routes/") && metodo === "DELETE") {
      const id = idDe(ruta)

      estado.rutas = estado.rutas.filter((r) => r.id !== id)

      return { ok: true, status: 204, json: async () => null }
    }

    return responder({ detail: `sin ruta: ${metodo} ${camino}` }, 404)
  }

  return estado
}

const conEntorno = async (callback, opciones = {}) => {
  const ventanaPrevia = globalThis.window
  const fetchPrevio = globalThis.fetch
  const almacenamiento = new Map()

  globalThis.window = {
    localStorage: {
      getItem: (clave) => almacenamiento.get(String(clave)) ?? null,
      setItem: (clave, valor) => almacenamiento.set(String(clave), String(valor)),
      removeItem: (clave) => almacenamiento.delete(String(clave)),
    },
    addEventListener() {},
  }

  const servidor = crearServidorFalso(opciones)

  resetPlannedRoutesServiceForTest()

  try {
    await callback({ servidor, almacenamiento })
  } finally {
    resetPlannedRoutesServiceForTest()

    if (ventanaPrevia === undefined) delete globalThis.window
    else globalThis.window = ventanaPrevia

    globalThis.fetch = fetchPrevio
  }
}

const esperar = async (veces = 12) => {
  for (let intento = 0; intento < veces; intento += 1) {
    await new Promise((listo) => setImmediate(listo))
    await nextTick()
  }
}

const parada = (nombre, lat, lng) => ({ name: nombre, lat, lng })

const buildRoutePoints = (count = 30) => {
  return Array.from({ length: count }, (_item, index) => ({
    lat: -33.45 + index * 0.0002,
    lng: -70.67 + index * 0.00025,
  }))
}

test("createPlannedRouteFromPoints keeps captured geometry when requested", () => {
  const points = buildRoutePoints()
  const route = createPlannedRouteFromPoints({
    points,
    includeRoutePoints: true,
  })

  assert.equal(route.stops.length, 8)
  assert.equal(route.routePoints.length, points.length)
  assert.equal(route.routingProvider, "captured")
  assert.ok(route.routingStopsSignature.length > 0)
})

test("createPlannedRouteFromPoints only creates stops by default", () => {
  const route = createPlannedRouteFromPoints({
    points: buildRoutePoints(),
  })

  assert.equal(route.stops.length, 8)
  assert.equal(route.routePoints.length, 0)
  assert.equal(route.routingProvider, "")
  assert.equal(route.routingStopsSignature, "")
})

test("createPlannedRouteFromPoints stores the source asset when provided", () => {
  const route = createPlannedRouteFromPoints({
    points: buildRoutePoints(),
    asset: {
      id: "asset-12",
      displayName: "Camion norte",
      patente: "AA-BB-12",
    },
  })

  assert.equal(route.assetId, "asset-12")
  assert.equal(route.assetLabel, "Camion norte - AA-BB-12")
})

test("createEmptyPlannedRoute seeds stops from the current GPS position", () => {
  const route = createEmptyPlannedRoute({
    centerPoint: {
      lat: -29.902669,
      lng: -71.25201,
    },
    asset: {
      id: "asset-18",
      displayName: "Camion La Serena",
      patente: "LS-001",
    },
  })

  assert.equal(route.assetId, "asset-18")
  assert.equal(route.assetLabel, "Camion La Serena - LS-001")
  assert.equal(route.stops[0].lat, -29.902669)
  assert.equal(route.stops[0].lng, -71.25201)
  assert.equal(route.stops[1].lat, -29.898669)
  assert.equal(route.stops[1].lng, -71.24801)
})

/**
 * Antes la lista era una sola para todo el navegador: quien operaba dos
 * empresas veia las rutas de una mientras miraba la otra.
 */
test("las rutas se guardan y se leen por empresa", async () => {
  await conEntorno(async () => {
    const empresa = ref("company-001")
    const { plannedRoutes, savePlannedRoutes, cargarRutasPlanificadas } = usePlannedRouteCatalog({
      companyId: empresa,
    })

    await cargarRutasPlanificadas()
    await savePlannedRoutes([
      {
        name: "Ruta A",
        stops: [parada("Origen", -33.45, -70.66), parada("Destino", -33.44, -70.65)],
      },
    ])

    assert.deepEqual(
      plannedRoutes.value.map((ruta) => ruta.name),
      ["Ruta A"],
    )

    empresa.value = "company-002"

    assert.deepEqual(plannedRoutes.value, [])

    await savePlannedRoutes([
      {
        name: "Ruta B",
        stops: [parada("Origen", -33.5, -70.7), parada("Destino", -33.51, -70.71)],
      },
    ])

    assert.deepEqual(
      plannedRoutes.value.map((ruta) => ruta.name),
      ["Ruta B"],
    )

    // Guardar en una empresa no puede borrar las de la otra. Cambiar de
    // empresa vuelve a pedir la lista: el servidor acota por empresa.
    empresa.value = "company-001"
    await esperar()

    assert.deepEqual(
      plannedRoutes.value.map((ruta) => ruta.name),
      ["Ruta A"],
    )
  })
})

/**
 * Guardar una lista vacia la reemplazaba por tres rutas de ejemplo de
 * Santiago, asi que borrarlas todas las resucitaba.
 */
test("borrar todas las rutas las deja borradas", async () => {
  await conEntorno(async () => {
    const empresa = ref("company-003")
    const { plannedRoutes, savePlannedRoutes, cargarRutasPlanificadas } = usePlannedRouteCatalog({
      companyId: empresa,
    })

    await cargarRutasPlanificadas()
    await savePlannedRoutes([
      {
        name: "Unica",
        stops: [parada("Origen", -33.45, -70.66), parada("Destino", -33.44, -70.65)],
      },
    ])

    assert.equal(plannedRoutes.value.length, 1)

    await savePlannedRoutes([])

    assert.deepEqual(plannedRoutes.value, [])
  })
})

test("una ruta con corredor guarda a que geocerca apunta", async () => {
  await conEntorno(async () => {
    const empresa = ref("company-004")
    const { plannedRoutes, savePlannedRoutes, cargarRutasPlanificadas } = usePlannedRouteCatalog({
      companyId: empresa,
    })

    await cargarRutasPlanificadas()
    await savePlannedRoutes([
      {
        name: "Con corredor",
        geofenceId: "geofence-7",
        stops: [parada("Origen", -33.45, -70.66), parada("Destino", -33.44, -70.65)],
      },
    ])

    assert.equal(plannedRoutes.value[0].geofenceId, "geofence-7")
    assert.equal(plannedRoutes.value[0].companyId, "company-004")
  })
})

test("guardar sin cambios no vuelve a mandar la ruta", async () => {
  /*
   * Quien llama pasa la lista completa cada vez que toca cualquier cosa.
   * Sin comparar contra lo guardado, mover una parada reescribiria el
   * plan entero.
   */
  await conEntorno(async ({ servidor }) => {
    const empresa = ref("company-005")
    const { plannedRoutes, savePlannedRoutes, cargarRutasPlanificadas } = usePlannedRouteCatalog({
      companyId: empresa,
    })

    await cargarRutasPlanificadas()
    await savePlannedRoutes([
      { name: "Una", stops: [parada("A", -33.45, -70.66), parada("B", -33.44, -70.65)] },
      { name: "Otra", stops: [parada("A", -33.4, -70.6), parada("B", -33.3, -70.5)] },
    ])

    const escriturasIniciales = servidor.llamadas.filter((l) => l.startsWith("PUT")).length

    assert.equal(escriturasIniciales, 2)

    await savePlannedRoutes(plannedRoutes.value)

    const escriturasDespues = servidor.llamadas.filter((l) => l.startsWith("PUT")).length

    assert.equal(escriturasDespues, escriturasIniciales)
  })
})

test("lo que quedo en el navegador se sube una sola vez", async () => {
  await conEntorno(async ({ servidor, almacenamiento }) => {
    almacenamiento.set(
      ROUTE_PLAN_STORAGE_KEY,
      JSON.stringify([
        {
          id: "planned-route-vieja",
          name: "Del navegador",
          companyId: "company-001",
          stops: [parada("A", -33.45, -70.66), parada("B", -33.44, -70.65)],
        },
      ]),
    )

    const { plannedRoutes, cargarRutasPlanificadas } = usePlannedRouteCatalog({
      companyId: ref("company-001"),
    })

    await cargarRutasPlanificadas()
    await esperar()

    assert.deepEqual(
      plannedRoutes.value.map((ruta) => ruta.name),
      ["Del navegador"],
    )

    const subidasPrimeraVez = servidor.llamadas.filter((l) => l.startsWith("PUT")).length

    // Un segundo arranque no la vuelve a subir: quedo marcada.
    resetPlannedRoutesServiceForTest()

    const segundo = usePlannedRouteCatalog({ companyId: ref("company-001") })

    await segundo.cargarRutasPlanificadas()
    await esperar()

    assert.equal(servidor.llamadas.filter((l) => l.startsWith("PUT")).length, subidasPrimeraVez)
  })
})
