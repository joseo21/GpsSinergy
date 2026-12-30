import assert from "node:assert/strict"
import { test } from "node:test"

import { getActivoTooltipContent } from "./assetMarkerTooltips.js"

const GEOCERCAS = [{ id: "geofence-68", name: "Oficina Sinergy", groupName: "Ciudades", type: "circle", active: true,
  center: { lat: -33.44, lng: -70.65 }, radius: 3000 }]
const activo = { id: "asset-1", vehiculo: "Camión 1", estado: "stopped", lat: -33.44, lng: -70.65, address: "Av. Alemania 0671, Temuco" }

test("el globo del mapa: la geocerca arriba y la direccion real debajo, nunca el grupo (30-12-2026)", () => {
  const con = getActivoTooltipContent(activo, GEOCERCAS, { useGeofenceLocationAddress: true })
  assert.match(con, /Oficina Sinergy<br><span class="opacity-60">Av\. Alemania 0671, Temuco<\/span>/)
  assert.doesNotMatch(con, /Ciudades/)
  const sin = getActivoTooltipContent(activo, GEOCERCAS, { useGeofenceLocationAddress: false })
  assert.doesNotMatch(sin, /Oficina Sinergy/)
  assert.match(sin, /Av\. Alemania 0671, Temuco/)
  const fuera = getActivoTooltipContent({ ...activo, lat: -38.7, lng: -72.6 }, GEOCERCAS, { useGeofenceLocationAddress: true })
  assert.doesNotMatch(fuera, /Oficina Sinergy|opacity-60/)
})
