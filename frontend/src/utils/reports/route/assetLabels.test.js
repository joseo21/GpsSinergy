import assert from "node:assert/strict"
import test from "node:test"

import { identificacionDeActivo, nombreDeActivo } from "./assetLabels.js"

test("el nombre que alguien escribio gana sobre la patente", () => {
  assert.equal(nombreDeActivo({ vehiculo: "Camión 4", patente: "ABCD12" }), "Camión 4")
})

test("sin nombre propio queda la patente", () => {
  assert.equal(nombreDeActivo({ patente: "ABCD12", imei: "863719067362203" }), "ABCD12")
})

test("un IMEI de nombre no es un nombre", () => {
  // El alta crea el equipo con el IMEI de nombre: repetirlo no identifica.
  const activo = { vehiculo: "863719067362203", imei: "863719067362203" }

  assert.equal(nombreDeActivo(activo), "Equipo ···7362203")
})

test("sin nada cargado el informe lo dice, no inventa", () => {
  assert.equal(nombreDeActivo({}), "Activo sin identificar")
  assert.equal(identificacionDeActivo({ imei: "8637" }), "IMEI 8637", "sin patente no se dice «Sin patente»")
})
