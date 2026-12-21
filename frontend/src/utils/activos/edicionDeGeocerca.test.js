import assert from "node:assert/strict"
import test from "node:test"

import { errorDeEdicionDeGeocerca, gruposAlElegir } from "./edicionDeGeocerca.js"

const grupos = [
  { id: "group-1", name: "Bodegas" },
  { id: "group-3", name: "Corredores" },
  { id: "derived-Nuevo.kml", name: "Nuevo.kml" },
]

test("elegir otro grupo reemplaza el que se mostraba y conserva los demas", () => {
  assert.deepEqual(gruposAlElegir({ groupName: "Corredores", groupIds: [3, 1] }, "Bodegas", grupos),
    { groupName: "Bodegas", groupIds: [1] })
  assert.deepEqual(gruposAlElegir({ groupName: "Bodegas", groupIds: [1, 7] }, "Corredores", grupos),
    { groupName: "Corredores", groupIds: [3, 7] })
})

test("una geocerca sin grupo pasa al elegido (antes groupIds [] lo anulaba)", () => {
  assert.deepEqual(gruposAlElegir({ groupName: "", groupIds: [] }, "Bodegas", grupos),
    { groupName: "Bodegas", groupIds: [1] })
})

test("«Sin grupo» quita todos", () => {
  assert.deepEqual(gruposAlElegir({ groupName: "Bodegas", groupIds: [1, 3] }, "", grupos),
    { groupName: "", groupIds: [] })
})

test("un grupo derivado va por nombre, sin groupIds", () => {
  assert.deepEqual(gruposAlElegir({ groupName: "Bodegas", groupIds: [1] }, "Nuevo.kml", grupos),
    { groupName: "Nuevo.kml", groupIds: undefined })
})

test("el error de la API se ubica en su campo", () => {
  assert.equal(errorDeEdicionDeGeocerca(new Error("El radio debe ser mayor que cero")).campo, "forma")
  assert.equal(errorDeEdicionDeGeocerca(new Error("Una ruta necesita al menos 2 puntos")).campo, "forma")
  assert.equal(errorDeEdicionDeGeocerca(new Error("Ese grupo no existe")).campo, "grupo")
  assert.equal(errorDeEdicionDeGeocerca(new Error("La geocerca necesita un nombre")).campo, "nombre")
  const sin = errorDeEdicionDeGeocerca(null)
  assert.equal(sin.campo, "")
  assert.match(sin.mensaje, /No se pudo guardar la geocerca/)
})
