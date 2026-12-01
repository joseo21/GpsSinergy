import { strict as assert } from "node:assert"
import { test } from "node:test"

import { conEquipos, listaDeEquipos, periodoConVehiculos, textoDeVehiculos } from "./vehiculosDelInforme.js"

test("los equipos elegidos viajan desnudos y solo si hay", () => {
  assert.equal(conEquipos(new URLSearchParams(), [5, "6", 83]).get("equipos"), "5,6,83")
  assert.equal(conEquipos(new URLSearchParams(), []).get("equipos"), null)
  assert.equal(conEquipos(new URLSearchParams(), undefined).get("equipos"), null)
  // un id con prefijo no viaja (ver «EL ID QUE VIAJA A LA API VA DESNUDO»)
  assert.deepEqual(listaDeEquipos(["asset-6", 7, "", null]), ["7"])
})

test("el encabezado dice cuantos vehiculos incluye", () => {
  assert.equal(textoDeVehiculos(3), "3 vehículos")
  assert.equal(textoDeVehiculos(1), "1 vehículo")
  assert.equal(textoDeVehiculos(0), "0 vehículos")
  assert.equal(textoDeVehiculos(1204), "1.204 vehículos")
  assert.equal(textoDeVehiculos(undefined), "")
  assert.equal(textoDeVehiculos(null), "", "sin el dato no se inventa un cero")
  assert.equal(periodoConVehiculos("1 al 7 de diciembre de 2026", 3), "1 al 7 de diciembre de 2026 · 3 vehículos")
  assert.equal(periodoConVehiculos("1 al 7", undefined), "1 al 7")
})
