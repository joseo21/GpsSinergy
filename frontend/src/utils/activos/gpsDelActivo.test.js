import assert from "node:assert/strict"
import test from "node:test"

import { confirmacionDeRetiro, imeiValido, sinGps, textoSinGps } from "./gpsDelActivo.js"

test("sin GPS es un estado propio", () => {
  assert.equal(sinGps({ estado: "sin_gps", imei: null }), true)
  assert.equal(sinGps({ estado: "nunca", imei: "860000000000001" }), false)
  assert.equal(sinGps({ estado: "offline" }), false)
})

test("dice desde cuando, en dd-mm-aaaa y en hora de Chile", () => {
  assert.equal(textoSinGps({ estado: "sin_gps", gpsRetiradoEn: "2026-12-23T02:30:00+00:00" }), "Sin GPS desde 22-12-2026")
  assert.equal(textoSinGps({ estado: "sin_gps" }), "Sin GPS")
})

test("el IMEI son 15 a 17 digitos", () => {
  assert.equal(imeiValido("860000000000001"), true)
  assert.equal(imeiValido("86000000000000"), false)
  assert.equal(imeiValido("86000000000000a"), false)
})

test("la confirmacion dice que se conserva", () => {
  const t = confirmacionDeRetiro({ imei: "860000000000001", vehiculo: "ABCD10" })
  assert.match(t, /860000000000001/)
  assert.match(t, /conserva su historial/)
  assert.match(t, /queda libre/)
})

test("el mapa no dibuja un vehiculo sin GPS: su ultima posicion es del equipo que tenia", async () => {
  const { posicionDeActivo } = await import("./posicionDeActivo.js")
  assert.deepEqual(posicionDeActivo({ estado: "offline", lat: -38.7, lng: -72.6 }), [-38.7, -72.6])
  assert.equal(posicionDeActivo({ estado: "sin_gps", lat: -38.7, lng: -72.6 }), null)
})
