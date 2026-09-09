import assert from "node:assert/strict"
import test from "node:test"

import { construirEventosDeGeocerca, construirHistorialDeGeocerca } from "./geofenceEventUtils.js"

const ACTIVO = {
  id: "asset-1",
  patente: "PRUEBA-01",
  vehiculo: "Camioneta 1",
  conductor: "Ana Torres",
}

const CIRCULO = {
  id: "geofence-1",
  name: "Planta Norte",
  type: "circle",
  center: { lat: -33.45, lng: -70.66 },
  radius: 300,
}

const RUTA = {
  id: "geofence-2",
  name: "Ruta Norte",
  type: "route",
  toleranceMeters: 100,
  coordinates: [
    { lat: -33.45, lng: -70.7 },
    { lat: -33.45, lng: -70.69 },
    { lat: -33.45, lng: -70.68 },
  ],
}

const enMinuto = (minuto) => new Date(Date.UTC(2026, 8, 9, 12, minuto)).toISOString()

const punto = (lat, lng, minuto, speed = 40) => ({
  lat,
  lng,
  speed,
  timestamp: enMinuto(minuto),
})

test("sin geocerca o con menos de dos posiciones no hay eventos", () => {
  assert.deepEqual(construirEventosDeGeocerca({ geocerca: null, puntos: [] }), [])
  assert.deepEqual(
    construirEventosDeGeocerca({
      geocerca: CIRCULO,
      activo: ACTIVO,
      puntos: [punto(-33.45, -70.66, 0)],
    }),
    [],
  )
})

/**
 * El evento se emite en el cambio de estado, no en cada posicion: un
 * vehiculo estacionado adentro reportando cada 15 segundos generaria
 * cientos de "entradas".
 */
test("un circulo produce una entrada y una salida, no una por reporte", () => {
  const eventos = construirEventosDeGeocerca({
    geocerca: CIRCULO,
    activo: ACTIVO,
    puntos: [
      punto(-33.5, -70.66, 0), // lejos
      punto(-33.45, -70.66, 10), // adentro
      punto(-33.4501, -70.66, 20), // sigue adentro
      punto(-33.4502, -70.66, 30), // sigue adentro
      punto(-33.5, -70.66, 40), // se fue
    ],
  })

  assert.deepEqual(
    eventos.map((evento) => evento.eventType),
    ["entry", "exit"],
  )
  assert.equal(eventos[0].date, enMinuto(10))
  assert.equal(eventos[1].date, enMinuto(40))
})

test("la salida informa cuanto tiempo estuvo adentro", () => {
  const [, salida] = construirEventosDeGeocerca({
    geocerca: CIRCULO,
    activo: ACTIVO,
    puntos: [punto(-33.5, -70.66, 0), punto(-33.45, -70.66, 10), punto(-33.5, -70.66, 100)],
  })

  assert.equal(salida.duration, "1 h 30 min")
  assert.match(salida.detail, /Salio de Planta Norte tras 1 h 30 min/)
})

test("los eventos llevan los datos del vehiculo", () => {
  const [entrada] = construirEventosDeGeocerca({
    geocerca: CIRCULO,
    activo: ACTIVO,
    puntos: [punto(-33.5, -70.66, 0), punto(-33.45, -70.66, 10, 62)],
  })

  assert.equal(entrada.patent, "PRUEBA-01")
  assert.equal(entrada.vehicle, "Camioneta 1")
  assert.equal(entrada.driver, "Ana Torres")
  assert.equal(entrada.speed, 62)
  assert.equal(entrada.eventLabel, "Entrada")
})

test("un activo sin conductor no deja el campo vacio", () => {
  const [entrada] = construirEventosDeGeocerca({
    geocerca: CIRCULO,
    activo: { id: "asset-2", patente: "X" },
    puntos: [punto(-33.5, -70.66, 0), punto(-33.45, -70.66, 10)],
  })

  assert.equal(entrada.driver, "Sin conductor")
})

test("un recorrido que nunca entra no genera eventos", () => {
  const eventos = construirEventosDeGeocerca({
    geocerca: CIRCULO,
    activo: ACTIVO,
    puntos: [punto(-33.6, -70.66, 0), punto(-33.7, -70.66, 10)],
  })

  assert.deepEqual(eventos, [])
})

/**
 * Para una ruta lo que importa es el desvio, y se informa un evento por
 * episodio: quien mira el panel vio una salida del camino, no cuarenta y
 * siete reportes fuera del corredor.
 */
test("una ruta informa un desvio por episodio", () => {
  const eventos = construirEventosDeGeocerca({
    geocerca: RUTA,
    activo: ACTIVO,
    puntos: [
      punto(-33.45, -70.7, 0),
      punto(-33.44, -70.697, 5), // afuera
      punto(-33.44, -70.694, 10), // afuera
      punto(-33.44, -70.691, 15), // afuera
      punto(-33.45, -70.688, 20), // volvio
      punto(-33.45, -70.68, 25),
    ],
  })

  assert.equal(eventos.length, 1)
  assert.equal(eventos[0].eventType, "deviation")
  assert.equal(eventos[0].eventLabel, "Desvio")
  assert.equal(eventos[0].duration, "10 min")
  assert.match(eventos[0].detail, /Se alejo hasta \d+ m del corredor de Ruta Norte/)
})

test("una ruta recorrida dentro del corredor no genera desvios", () => {
  const eventos = construirEventosDeGeocerca({
    geocerca: RUTA,
    activo: ACTIVO,
    puntos: [
      punto(-33.45, -70.7, 0),
      punto(-33.45, -70.695, 5),
      punto(-33.45, -70.69, 10),
      punto(-33.45, -70.68, 15),
    ],
  })

  assert.deepEqual(eventos, [])
})

test("el historial junta varios activos y ordena del mas nuevo al mas viejo", () => {
  const historial = construirHistorialDeGeocerca({
    geocerca: CIRCULO,
    recorridos: [
      {
        activo: ACTIVO,
        puntos: [punto(-33.5, -70.66, 0), punto(-33.45, -70.66, 10)],
      },
      {
        activo: { id: "asset-2", patente: "PRUEBA-02", vehiculo: "Camion 2" },
        puntos: [punto(-33.5, -70.66, 0), punto(-33.45, -70.66, 50)],
      },
    ],
  })

  assert.equal(historial.length, 2)
  assert.equal(historial[0].patent, "PRUEBA-02")
  assert.equal(historial[1].patent, "PRUEBA-01")
})
