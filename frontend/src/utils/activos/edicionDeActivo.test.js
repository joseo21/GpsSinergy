import assert from "node:assert/strict"
import { test } from "node:test"

import { campoDelError, cuerpoDeEdicionDeActivo } from "./edicionDeActivo.js"

const ORIGINAL = {
  name: "Camión 1", displayName: "Camión 1", assetType: "truck", mapIcon: "vehicle-truck",
  trackerModel: "teltonika-fmc130", imei: "865124072000001", description: "", sucursalId: "",
  noMideMotor: false, ralentiOperativo: false, capacidadEstanqueL: "", assetTagIds: ["1"],
}

test("sin cambios no manda nada", () => {
  assert.deepEqual(cuerpoDeEdicionDeActivo({ ...ORIGINAL }, ORIGINAL), {})
})

test("el nombre va como `vehiculo`, el campo que la API guarda", () => {
  assert.deepEqual(cuerpoDeEdicionDeActivo({ ...ORIGINAL, displayName: "Camión norte" }, ORIGINAL), { vehiculo: "Camión norte" })
  // Un solo «Nombre» desde el 29-12-2026: `name` ya no es un campo del formulario.
  assert.deepEqual(cuerpoDeEdicionDeActivo({ ...ORIGINAL, name: "Interno 7" }, ORIGINAL), {})
})

test("la patente va en mayusculas y sin espacios de mas; borrarla manda null", () => {
  assert.deepEqual(cuerpoDeEdicionDeActivo({ ...ORIGINAL, patente: " abcd  12 " }, ORIGINAL), { patente: "ABCD 12" })
  assert.deepEqual(cuerpoDeEdicionDeActivo({ ...ORIGINAL, patente: "" }, { ...ORIGINAL, patente: "ABCD12" }), { patente: null })
  assert.deepEqual(cuerpoDeEdicionDeActivo({ ...ORIGINAL, patente: "abcd12" }, { ...ORIGINAL, patente: "ABCD12" }), {})
})

test("tipo, modelo, IMEI, descripción, etiquetas, estanque y marcas, con los nombres de la API", () => {
  const cuerpo = cuerpoDeEdicionDeActivo({
    ...ORIGINAL, assetType: "bus", mapIcon: "vehicle-bus", trackerModel: "teltonika-fmc650",
    imei: " 865124072000099 ", description: "Rampla de frío", noMideMotor: true,
    capacidadEstanqueL: 400, assetTagIds: ["2", "1"],
  }, ORIGINAL)
  assert.deepEqual(cuerpo, {
    assetType: "bus", mapIcon: "vehicle-bus", modelo: "teltonika-fmc650", imei: "865124072000099",
    notas: "Rampla de frío", noMideMotor: true, capacidadEstanqueL: 400, assetTagIds: ["1", "2"],
  })
})

test("ningún «-» ni texto de relleno; vacío es null", () => {
  const cuerpo = cuerpoDeEdicionDeActivo({ ...ORIGINAL, description: " ", capacidadEstanqueL: "", trackerModel: "-" },
    { ...ORIGINAL, description: "Algo", capacidadEstanqueL: 300 })
  assert.deepEqual(cuerpo, { notas: null, capacidadEstanqueL: null })
  assert.ok(!JSON.stringify(cuerpo).includes('"-"'))
})

test("el error de la API va a su campo", () => {
  assert.equal(campoDelError("El IMEI 865 ya está registrado en otro activo"), "imei")
  assert.equal(campoDelError("IMEI inválido: deben ser 15 a 17 dígitos"), "imei")
  assert.equal(campoDelError("Falta el permiso assets-manage:edit"), "")
})

test("tiene CAN viaja solo si cambió, y la lectura al instalar nunca (tanda 10)", () => {
  const original = { displayName: "A", tieneCan: false, odometroInicialKm: 150000 }
  assert.deepEqual(cuerpoDeEdicionDeActivo({ ...original }, original), {})
  assert.deepEqual(cuerpoDeEdicionDeActivo({ ...original, tieneCan: true, odometroInicialKm: 1 }, original), { tieneCan: true })
  // Sin declarar no se manda nada
  assert.deepEqual(cuerpoDeEdicionDeActivo({ displayName: "A", tieneCan: null }, { displayName: "A", tieneCan: null }), {})
  assert.equal(campoDelError("Sin CAN, el odómetro al instalar es obligatorio"), "odometroInicial")
})
