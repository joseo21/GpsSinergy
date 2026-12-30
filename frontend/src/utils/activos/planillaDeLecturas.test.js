import assert from "node:assert/strict"
import { test } from "node:test"

import { claveDeTitulo, filasDePlanilla, valorDeCelda } from "./planillaDeLecturas.js"

test("los titulos de la plantilla y variantes", () => {
  assert.equal(claveDeTitulo("Odómetro (km)"), "odometroKm")
  assert.equal(claveDeTitulo("odometro"), "odometroKm")
  assert.equal(claveDeTitulo("Fecha de lectura (dd-mm-aaaa)"), "fecha")
  assert.equal(claveDeTitulo("Hora (HH:MM, opcional)"), "hora")
  assert.equal(claveDeTitulo("Otra cosa"), "")
})

test("las celdas como las da ExcelJS", () => {
  assert.equal(valorDeCelda(new Date(Date.UTC(2026, 11, 28))), "28-12-2026")
  assert.equal(valorDeCelda(new Date(Date.UTC(1899, 11, 30, 8, 30)), "hora"), "08:30")
  assert.equal(valorDeCelda({ richText: [{ text: "ABCD" }, { text: "11" }] }), "ABCD11")
  assert.equal(valorDeCelda({ formula: "A1", result: 150000 }), 150000)
  assert.equal(valorDeCelda(" 78.540 "), "78.540")
  assert.equal(valorDeCelda(null), "")
})

test("las filas: la de los vehiculos que nadie lleno se salta", () => {
  const matriz = [
    ["Patente", "Nombre", "IMEI", "Odómetro (km)", "Horómetro (h, opcional)", "Fecha de lectura (dd-mm-aaaa)", "Hora (HH:MM, opcional)"],
    ["ABCD11", "Camión 1", "865124072000001", "78.540", "", "28-12-2026", ""],
    ["", "Camión 2", "865124072000002", "", "", "", ""],
    ["", "", "", "", "", "", ""],
  ]
  assert.deepEqual(filasDePlanilla(matriz), [
    { fila: 2, patente: "ABCD11", nombre: "Camión 1", imei: "865124072000001", odometroKm: "78.540", horometroH: "", fecha: "28-12-2026", hora: "" },
  ])
})
