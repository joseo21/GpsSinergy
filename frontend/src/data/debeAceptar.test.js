/*
 * EL EQUIPO QUE SE CALLA PASA A OFFLINE SIN RECARGAR (11-12-2026): un dato
 * del vivo con el MISMO instante se acepta si cambio si esta en linea.
 */
import { test } from "node:test"
import { strict as assert } from "node:assert"

import { debeAceptar, mapearPosicion } from "./apiTelemetryStream.js"

const TS = "2026-12-11T12:00:00Z"
const previo = (online) => mapearPosicion({ imei: "1", ts: TS, lat: -33, lon: -70, speed: 0, online }, "asset-1")

test("el mismo instante, ahora offline: se acepta (el equipo se callo)", () => {
  assert.equal(debeAceptar(previo(true), { ts: TS, online: false }), true)
})
test("el mismo instante, mismo estado: no (nada cambio)", () => {
  assert.equal(debeAceptar(previo(true), { ts: TS, online: true }), false)
  assert.equal(debeAceptar(previo(false), { ts: TS, online: false }), false)
})
test("el mismo instante sin `online`: no", () => {
  assert.equal(debeAceptar(previo(true), { ts: TS }), false)
})
test("uno mas viejo, nunca (un buffer de ayer no lleva el vehiculo al pasado)", () => {
  assert.equal(debeAceptar(previo(true), { ts: "2026-12-10T12:00:00Z", online: false }), false)
})
test("uno mas nuevo, siempre; y sin previo, siempre", () => {
  assert.equal(debeAceptar(previo(false), { ts: "2026-12-11T12:05:00Z", online: true }), true)
  assert.equal(debeAceptar({ id: "asset-1" }, { ts: TS, online: false }), true)
})
