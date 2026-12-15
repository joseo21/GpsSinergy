import { strict as assert } from "node:assert"
import { test } from "node:test"

import { conGruposDeVehiculos, gruposParaElInforme } from "./gruposDelInforme.js"

test("solo los activos, ordenados por nombre", () => {
  const g = gruposParaElInforme([
    { id: 2, name: "Zona sur", assetIds: [] },
    { id: "3", name: "Apagado", active: false },
    { id: 1, name: "Bodega", assetIds: [] },
  ])
  assert.deepEqual(g.map((x) => [x.id, x.name]), [["1", "Bodega"], ["2", "Zona sur"]])
})

test("la pertenencia sale del grupo, con el id del activo prefijado o desnudo", () => {
  const grupos = gruposParaElInforme([{ id: 7, name: "Norte", assetIds: ["asset-1", "3"] }])
  const activos = conGruposDeVehiculos([{ id: "asset-1" }, { id: "2" }, { id: "3", vehicleGroupIds: ["9"] }], grupos)
  assert.deepEqual(activos.map((a) => a.vehicleGroupIds), [["7"], undefined, ["9", "7"]])
})

test("sin grupos no toca los activos", () => {
  const activos = [{ id: "1" }]
  assert.equal(conGruposDeVehiculos(activos, []), activos)
})
