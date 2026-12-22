import assert from "node:assert/strict"
import test from "node:test"

import { MOTIVO_NUNCA, opcionesDeVehiculos, pideLectura } from "./nuncaReporto.js"

const vehiculos = [
  { id: "1", plate: "NUN001", assetName: "Nunca", neverReported: true },
  { id: "2", plate: "ABC123", assetName: "Camion" },
  { id: "3", plate: "XYZ999", estado: "nunca" },
]

test("los que nunca reportaron van al final", () => {
  assert.deepEqual(opcionesDeVehiculos(vehiculos).map((o) => o.id), ["2", "1", "3"])
})

test("por km u horas: deshabilitados con el motivo", () => {
  for (const criterio of ["Odometro", "Horometro"]) {
    const nunca = opcionesDeVehiculos(vehiculos, { criterio }).filter((o) => o.nunca)
    assert.ok(nunca.every((o) => o.deshabilitado && o.texto.endsWith(MOTIVO_NUNCA)))
  }
})

test("por fecha: se pueden elegir, con el aviso como nota", () => {
  const nunca = opcionesDeVehiculos(vehiculos, { criterio: "Fecha/Hora" }).filter((o) => o.nunca)
  assert.ok(nunca.every((o) => !o.deshabilitado && o.texto.includes(MOTIVO_NUNCA)))
  assert.equal(pideLectura("Fecha/Hora"), false)
})

test("sin GPS (tanda 7): la misma regla, con su propio motivo", () => {
  const [o] = opcionesDeVehiculos([{ id: "9", plate: "SGP001", estado: "sin_gps" }], { criterio: "Odometro" })
  assert.ok(o.deshabilitado && o.nunca)
  assert.match(o.texto, /Sin GPS instalado: sin lecturas nuevas de kilometraje u horas$/)
})
