import assert from "node:assert/strict"
import test from "node:test"

import { identificacionDeActivo, nombreDeActivo } from "./assetLabels.js"

test("el nombre que alguien escribio gana sobre la patente", () => {
  assert.equal(nombreDeActivo({ vehiculo: "Camión 4", patente: "ABCD12" }), "Camión 4")
})

test("sin nombre propio queda la patente", () => {
  assert.equal(nombreDeActivo({ patente: "ABCD12", imei: "863719067362203" }), "ABCD12")
})

test("un equipo que se llama por su IMEI se nombra como en Flota: el IMEI entero", () => {
  // 20-11-2026: el informe nombra igual que la columna «Activo» de Flota.
  const activo = { vehiculo: "863719067362203", imei: "863719067362203" }

  assert.equal(nombreDeActivo(activo), "863719067362203")
})

test("sin nada cargado el informe lo dice, no inventa", () => {
  assert.equal(nombreDeActivo({}), "Activo sin identificar")
  assert.equal(identificacionDeActivo({ imei: "8637" }), "IMEI 8637", "sin patente no se dice «Sin patente»")
})
