import assert from "node:assert/strict"
import test from "node:test"

import { nombreDeVehiculo, patenteDeVehiculo, vehiculoEnUnaLinea } from "./nombreDeVehiculo.js"

test("el nombre es el de la columna «Activo» de Flota, y la patente solo si esta cargada", () => {
  const conPatente = { vehiculo: "BHVR49 - 25 - TF", patente: "BHVR49", name: "otro" }
  assert.equal(nombreDeVehiculo(conPatente), "BHVR49 - 25 - TF")
  assert.equal(patenteDeVehiculo(conPatente), "BHVR49")
  assert.equal(vehiculoEnUnaLinea(conPatente), "BHVR49 - 25 - TF · BHVR49")

  const sinPatente = { vehiculo: "863719067362203", patente: null, imei: "863719067362203" }
  assert.equal(patenteDeVehiculo(sinPatente), "")
  assert.equal(vehiculoEnUnaLinea(sinPatente), "863719067362203", "nunca «Sin patente»")
  assert.equal(nombreDeVehiculo({ imei: "865124072000001" }), "865124072000001", "sin nombre, el IMEI, como Flota")
})
