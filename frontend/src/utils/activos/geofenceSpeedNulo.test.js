import assert from "node:assert/strict"
import test from "node:test"

import { construirEventosDeGeocerca } from "./geofenceEventUtils.js"

/*
 * Un evento de geocerca informaba "0 km/h" cuando el punto no traia
 * velocidad. Cero significa DETENIDO, que es una afirmacion sobre el
 * vehiculo y no sobre el dato que falta.
 */
const GEOCERCA = {
  id: "g1",
  nombre: "Bodega",
  type: "circle",
  center: { lat: -33.4, lng: -70.6 },
  radius: 800,
}
const ACTIVO = { id: "a1", vehiculo: "PLFL53", patente: "ABCD12" }

const punto = (lat, lng, minuto, speed) => ({
  lat,
  lng,
  timestamp: `2026-09-24T10:${String(minuto).padStart(2, "0")}:00Z`,
  ...(speed === undefined ? {} : { speed }),
})

// Afuera, adentro, afuera: genera una entrada y una salida.
const recorrido = (speed) => [
  punto(-33.5, -70.7, 0, speed),
  punto(-33.4, -70.6, 5, speed),
  punto(-33.5, -70.7, 10, speed),
]

test("sin velocidad en el punto, el evento no dice 0 km/h", () => {
  const eventos = construirEventosDeGeocerca({
    geocerca: GEOCERCA, activo: ACTIVO, puntos: recorrido(undefined),
  })

  assert.ok(eventos.length > 0, "tiene que haber al menos un evento")
  eventos.forEach((e) => {
    assert.notEqual(e.speed, 0, "0 km/h es 'detenido', no 'sin dato'")
    assert.equal(e.speed, null)
  })
})

test("con velocidad de VERDAD, el evento la informa", () => {
  const eventos = construirEventosDeGeocerca({
    geocerca: GEOCERCA, activo: ACTIVO, puntos: recorrido(62),
  })

  assert.ok(eventos.length > 0)
  assert.ok(eventos.every((e) => e.speed === 62))
})

test("y una velocidad de 0 REPORTADA sigue siendo 0", () => {
  // Cero es una medicion legitima -- el vehiculo entro a la bodega
  // detenido -- y hay que poder distinguirla de no tener el dato.
  const eventos = construirEventosDeGeocerca({
    geocerca: GEOCERCA, activo: ACTIVO, puntos: recorrido(0),
  })

  assert.ok(eventos.length > 0)
  assert.ok(eventos.every((e) => e.speed === 0))
})
