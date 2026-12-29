import test from "node:test"
import assert from "node:assert/strict"

import { rutaEnKml, tramosParaKml } from "./rutaEnKml.js"

const filas = [
  { assetId: "asset-1", lat: -33.45, lng: -70.66, timestamp: "2026-12-28T12:10:00Z" },
  { assetId: "asset-1", lat: -33.44, lng: -70.65, timestamp: "2026-12-28T12:00:00Z" },
  { assetId: "asset-1", lat: null, lng: null, timestamp: "2026-12-28T12:05:00Z" },
  { assetId: "asset-1", lat: 0, lng: 0, timestamp: "2026-12-28T12:06:00Z" },
  { assetId: "asset-2", lat: -38.7, lng: -72.6, timestamp: "2026-12-28T12:00:00Z" },
]

test("una linea por vehiculo, en orden de tiempo, sin puntos invalidos", () => {
  const tramos = tramosParaKml(filas, (id) => ({ "asset-1": "ABCD11", "asset-2": "ABCD12" })[id])
  assert.equal(tramos.length, 2)
  assert.equal(tramos[0].nombre, "ABCD11")
  assert.deepEqual(tramos[0].puntos.map((p) => p.lat), [-33.44, -33.45])
  assert.equal(tramos[1].puntos.length, 1)
})

test("el KML lleva lng,lat en ese orden, inicio y fin, y escapa el texto", () => {
  const kml = rutaEnKml({ titulo: "Recorrido <A&B>", tramos: tramosParaKml(filas, () => "Camión 1") })
  assert.match(kml, /<kml xmlns="http:\/\/www.opengis.net\/kml\/2.2">/)
  assert.match(kml, /<coordinates>-70.65,-33.44,0 -70.66,-33.45,0<\/coordinates>/)
  assert.match(kml, /Recorrido &lt;A&amp;B&gt;/)
  assert.match(kml, /Inicio · Camión 1/)
  assert.match(kml, /Fin · Camión 1/)
  assert.match(kml, /28-12-2026 09:00/)
  // Un vehiculo con un solo punto: marca de inicio y sin linea.
  assert.equal((kml.match(/<LineString>/g) || []).length, 1)
})
