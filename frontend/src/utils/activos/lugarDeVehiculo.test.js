import { strict as assert } from "node:assert"
import { test } from "node:test"

import { lugarVisible } from "./lugarDeVehiculo.js"

test("la columna Lugar muestra la direccion real o «—», nunca el texto de la API", () => {
  assert.equal(lugarVisible("Ultima ubicacion registrada de 863719067362203"), "—")
  assert.equal(lugarVisible("Última ubicación registrada"), "—")
  assert.equal(lugarVisible("Buscando dirección…"), "—")
  assert.equal(lugarVisible("Sin dirección"), "—")
  assert.equal(lugarVisible("-33.45, -70.66"), "—", "las coordenadas solas no son un lugar")
  assert.equal(lugarVisible(""), "—")
  assert.equal(lugarVisible(undefined), "—")
  assert.equal(lugarVisible("Av. Américo Vespucio 1501, Pudahuel"), "Av. Américo Vespucio 1501, Pudahuel")
})
