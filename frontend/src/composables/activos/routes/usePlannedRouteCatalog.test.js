import assert from "node:assert/strict"
import test from "node:test"
import { ref } from "vue"

import {
  createEmptyPlannedRoute,
  createPlannedRouteFromPoints,
  usePlannedRouteCatalog,
} from "./usePlannedRouteCatalog.js"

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
test("las rutas se guardan y se leen por empresa", () => {
  const empresa = ref("company-001")
  const { plannedRoutes, savePlannedRoutes } = usePlannedRouteCatalog({ companyId: empresa })

  savePlannedRoutes([
    {
      name: "Ruta A",
      stops: [
        { name: "Origen", lat: -33.45, lng: -70.66 },
        { name: "Destino", lat: -33.44, lng: -70.65 },
      ],
    },
  ])

  assert.deepEqual(
    plannedRoutes.value.map((ruta) => ruta.name),
    ["Ruta A"],
  )

  empresa.value = "company-002"

  assert.deepEqual(plannedRoutes.value, [])

  savePlannedRoutes([
    {
      name: "Ruta B",
      stops: [
        { name: "Origen", lat: -33.5, lng: -70.7 },
        { name: "Destino", lat: -33.51, lng: -70.71 },
      ],
    },
  ])

  assert.deepEqual(
    plannedRoutes.value.map((ruta) => ruta.name),
    ["Ruta B"],
  )

  // Guardar en una empresa no puede borrar las de la otra.
  empresa.value = "company-001"

  assert.deepEqual(
    plannedRoutes.value.map((ruta) => ruta.name),
    ["Ruta A"],
  )
})

/**
 * Guardar una lista vacia la reemplazaba por tres rutas de ejemplo de
 * Santiago, asi que borrarlas todas las resucitaba.
 */
test("borrar todas las rutas las deja borradas", () => {
  const empresa = ref("company-003")
  const { plannedRoutes, savePlannedRoutes } = usePlannedRouteCatalog({ companyId: empresa })

  savePlannedRoutes([
    {
      name: "Unica",
      stops: [
        { name: "Origen", lat: -33.45, lng: -70.66 },
        { name: "Destino", lat: -33.44, lng: -70.65 },
      ],
    },
  ])

  assert.equal(plannedRoutes.value.length, 1)

  savePlannedRoutes([])

  assert.deepEqual(plannedRoutes.value, [])
})

test("una ruta con corredor guarda a que geocerca apunta", () => {
  const empresa = ref("company-004")
  const { plannedRoutes, savePlannedRoutes } = usePlannedRouteCatalog({ companyId: empresa })

  savePlannedRoutes([
    {
      name: "Con corredor",
      geofenceId: "geofence-7",
      stops: [
        { name: "Origen", lat: -33.45, lng: -70.66 },
        { name: "Destino", lat: -33.44, lng: -70.65 },
      ],
    },
  ])

  assert.equal(plannedRoutes.value[0].geofenceId, "geofence-7")
  assert.equal(plannedRoutes.value[0].companyId, "company-004")
})
