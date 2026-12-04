import { strict as assert } from "node:assert"
import { test } from "node:test"

import {
  atajoDelPeriodo, atajosDePeriodo, fraseDeResumen, listaCorta, nombreCorto, periodoEnPalabras,
  tarjetaDeVehiculos, textoDeGenerar, textoDeListo, textoDeSeleccion,
} from "./seleccionDeVehiculos.js"

const TRES = ["BYGY90", "HWFY29", "KXSG70"]

test("el pie dice cuantos de cuantos y cuales, o que entran todos", () => {
  assert.equal(textoDeSeleccion(TRES, 102), "3 de 102 seleccionados · BYGY90, HWFY29, KXSG70")
  assert.equal(textoDeSeleccion(["A"], 102), "1 de 102 seleccionado · A")
  assert.equal(textoDeSeleccion([], 102), "Ningún vehículo elegido: se incluirán todos")
  assert.equal(listaCorta(["A", "B", "C", "D", "E", "F", "G"]), "A, B, C, D, E y 2 más")
})

test("los botones dicen con cuantos vehiculos", () => {
  assert.equal(textoDeGenerar(3, 102), "Generar · 3 vehículos")
  assert.equal(textoDeGenerar(1, 102), "Generar · 1 vehículo")
  assert.equal(textoDeGenerar(0, 102), "Generar · todos los vehículos (102)")
  assert.equal(textoDeGenerar(0, 1204), "Generar · todos los vehículos (1.204)")
  assert.equal(textoDeListo(3), "Listo · 3 vehículos")
  assert.equal(textoDeListo(0), "Listo · todos los vehículos")
})

test("la tarjeta del celular", () => {
  assert.deepEqual(tarjetaDeVehiculos(TRES, 102), { titulo: "3 vehículos elegidos", detalle: "BYGY90 · HWFY29 · KXSG70" })
  assert.deepEqual(tarjetaDeVehiculos([], 102), { titulo: "Todos los vehículos (102)", detalle: "" })
})

test("el nombre corto es lo anterior al primer guion", () => {
  assert.equal(nombreCorto("HWFY29 - 182 - SIMPLE"), "HWFY29")
  assert.equal(nombreCorto({ vehiculo: "BYGY90 - 3 - TF" }), "BYGY90")
  assert.equal(nombreCorto({ imei: "865124071508743" }), "865124071508743")
})

test("los atajos del periodo", () => {
  const hoy = new Date(2026, 11, 4) // 04-12-2026
  assert.deepEqual(atajosDePeriodo(hoy), {
    ayer: { desde: "2026-12-03", hasta: "2026-12-03" },
    siete: { desde: "2026-11-27", hasta: "2026-12-04" },
    mes: { desde: "2026-12-01", hasta: "2026-12-04" },
  })
  assert.equal(atajoDelPeriodo("2026-11-27", "2026-12-04", hoy), "siete")
  assert.equal(atajoDelPeriodo("2026-11-01", "2026-12-04", hoy), "otro")
})

test("la frase de resumen", () => {
  assert.equal(periodoEnPalabras("2026-11-27", "2026-12-04"), "del 27-11 al 04-12-2026")
  assert.equal(periodoEnPalabras("2025-12-27", "2026-01-04"), "del 27-12-2025 al 04-01-2026")
  assert.equal(fraseDeResumen({ n: 3, total: 102, desde: "2026-11-27", hasta: "2026-12-04" }),
    "El informe incluirá solo los 3 vehículos elegidos, del 27-11 al 04-12-2026.")
  assert.equal(fraseDeResumen({ n: 0, total: 102, desde: "2026-11-27", hasta: "2026-12-04" }),
    "El informe incluirá todos los vehículos (102), del 27-11 al 04-12-2026.")
})
