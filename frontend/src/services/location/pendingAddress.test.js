import assert from "node:assert/strict"
import test from "node:test"

import {
  DIRECCION_IMPOSIBLE,
  DIRECCION_PENDIENTE,
  formatPendingAddress,
  isResolvableAddressPlaceholder,
  shouldResolveReverseGeocode,
} from "./reverseGeocodingService.js"

const COORD = { lat: -33.448, lng: -70.6702 }

test("una direccion que todavia no llego se dice con palabras, no con coordenadas", () => {
  const etiqueta = formatPendingAddress(COORD)

  assert.equal(etiqueta, DIRECCION_PENDIENTE)
  // La regresion concreta: antes salia "Coordenadas -33.4480, -70.6702" en
  // la celda de ubicacion, que parece un dato resuelto.
  assert.ok(!etiqueta.includes("-33.4"), `no debe traer la latitud: ${etiqueta}`)
  assert.ok(!etiqueta.includes("Coordenadas"), `no debe decir Coordenadas: ${etiqueta}`)
})

test("cuando la busqueda ya fallo se dice que no hay, no que se esta buscando", () => {
  assert.equal(formatPendingAddress(COORD, { fallo: true }), DIRECCION_IMPOSIBLE)
})

test("sin coordenada no hay nada que esperar", () => {
  assert.equal(formatPendingAddress(null), DIRECCION_IMPOSIBLE)
  assert.equal(formatPendingAddress({ lat: null, lng: null }), DIRECCION_IMPOSIBLE)
  assert.equal(formatPendingAddress({ lat: -33.4, lng: "" }), DIRECCION_IMPOSIBLE)
})

test("los dos textos siguen siendo candidatos a resolverse", () => {
  // Si no lo fueran, la primera vuelta escribiria "Buscando direccion..."
  // en la fila y ninguna vuelta posterior la reintentaria: la direccion
  // no llegaria nunca.
  assert.equal(isResolvableAddressPlaceholder(DIRECCION_PENDIENTE), true)
  assert.equal(isResolvableAddressPlaceholder(DIRECCION_IMPOSIBLE), true)
  assert.equal(
    shouldResolveReverseGeocode({ direccion: DIRECCION_PENDIENTE, ...COORD }),
    true,
  )
  assert.equal(
    shouldResolveReverseGeocode({ direccion: DIRECCION_IMPOSIBLE, ...COORD }),
    true,
  )
})

test("una direccion de verdad no la pisa ninguno de los dos textos", () => {
  assert.equal(isResolvableAddressPlaceholder("Av. Providencia 1234, Santiago"), false)
})
