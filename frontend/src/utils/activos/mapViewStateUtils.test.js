import assert from "node:assert/strict"
import test from "node:test"

import { DEFAULT_MAP_TYPE, normalizeMapViewState, sameMapViewState } from "./mapViewStateUtils.js"

test("guarda el encuadre completo", () => {
  const estado = normalizeMapViewState({
    mapType: "satellite",
    center: { lat: -33.4489, lng: -70.6693 },
    zoom: 15,
    showGeofences: false,
    showKpis: false,
    showMovementTrails: true,
  })

  assert.equal(estado.mapType, "satellite")
  assert.deepEqual(estado.center, { lat: -33.4489, lng: -70.6693 })
  assert.equal(estado.zoom, 15)
  assert.equal(estado.showGeofences, false)
  assert.equal(estado.showMovementTrails, true)
})

test("una capa que ya no existe cae en la de siempre", () => {
  assert.equal(normalizeMapViewState({ mapType: "callejero-viejo" }).mapType, DEFAULT_MAP_TYPE)
  assert.equal(normalizeMapViewState({}).mapType, DEFAULT_MAP_TYPE)
})

test("un zoom imposible se recorta en vez de romper el mapa", () => {
  assert.equal(normalizeMapViewState({ zoom: 99 }).zoom, 20)
  assert.equal(normalizeMapViewState({ zoom: -4 }).zoom, 2)
  assert.equal(normalizeMapViewState({ zoom: "quince" }).zoom, null)
})

test("un centro a medias no se usa: el mapa saltaria a donde nadie eligio", () => {
  assert.equal(normalizeMapViewState({ center: { lat: -33.4 } }).center, null)
  assert.equal(normalizeMapViewState({ center: { lat: NaN, lng: -70 } }).center, null)
  assert.equal(normalizeMapViewState({ center: "Santiago" }).center, null)
})

test("una coordenada fuera del planeta se recorta al planeta", () => {
  const estado = normalizeMapViewState({ center: { lat: -120, lng: 999 } })

  assert.deepEqual(estado.center, { lat: -90, lng: 180 })
})

test("las geocercas se ven salvo que se hayan apagado", () => {
  assert.equal(normalizeMapViewState({}).showGeofences, true)
  assert.equal(normalizeMapViewState({ showGeofences: false }).showGeofences, false)
  // Un "false" de texto no es false: si no es booleano, vale el defecto.
  assert.equal(normalizeMapViewState({ showGeofences: "false" }).showGeofences, true)
})

test("mover el mapa un milimetro no cuenta como cambio sin guardar", () => {
  const guardado = { zoom: 13, center: { lat: -33.4489, lng: -70.6693 }, mapType: "standard" }
  const casiIgual = {
    zoom: 13,
    center: { lat: -33.44890001, lng: -70.66930002 },
    mapType: "standard",
  }

  assert.equal(sameMapViewState(guardado, casiIgual), true)
})

test("mover el mapa de verdad si cuenta", () => {
  const guardado = { zoom: 13, center: { lat: -33.4489, lng: -70.6693 } }

  assert.equal(sameMapViewState(guardado, { ...guardado, zoom: 14 }), false)
  assert.equal(
    sameMapViewState(guardado, { ...guardado, center: { lat: -33.5, lng: -70.6693 } }),
    false,
  )
  assert.equal(sameMapViewState(guardado, { ...guardado, mapType: "satellite" }), false)
  assert.equal(sameMapViewState(guardado, { ...guardado, showGeofences: false }), false)
})

test("el estado del mapa sobrevive la vuelta completa por el espacio", () => {
  // Lo que se guarda tiene que volver igual: si la ida y la vuelta no
  // coinciden, el boton Guardar se enciende solo al restaurar.
  const enPantalla = {
    mapType: "satellite",
    center: { lat: -33.44890123, lng: -70.66931234 },
    zoom: 16,
    showGeofences: false,
    showKpis: true,
    showMovementTrails: true,
  }

  const guardado = normalizeMapViewState(enPantalla)
  const restaurado = normalizeMapViewState(JSON.parse(JSON.stringify(guardado)))

  assert.deepEqual(restaurado, guardado)
  assert.equal(sameMapViewState(enPantalla, restaurado), true)
})
