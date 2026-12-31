import assert from "node:assert/strict"
import test from "node:test"

import { areaM2, bordeAlNorte, largoM, pasosDeGeocerca, resumenDeForma, textoDeArea, textoDeLargo } from "./medidasDeGeocerca.js"

test("area y largo en metros, con texto chileno", () => {
  // Un cuadrado de ~100 m de lado en Santiago: ~1 ha.
  const d = 100 / 111320
  const cuadrado = [{ lat: -33.44, lng: -70.65 }, { lat: -33.44 + d, lng: -70.65 }, { lat: -33.44 + d, lng: -70.65 + d / Math.cos((33.44 * Math.PI) / 180) }, { lat: -33.44, lng: -70.65 + d / Math.cos((33.44 * Math.PI) / 180) }]
  const a = areaM2(cuadrado)
  assert.ok(Math.abs(a - 10000) < 200, String(a))
  assert.equal(textoDeArea(850), "850 m²")
  assert.equal(textoDeArea(12500), "1,25 ha")
  assert.ok(Math.abs(largoM([{ lat: -33.44, lng: -70.65 }, bordeAlNorte({ lat: -33.44, lng: -70.65 }, 1500)]) - 1500) < 1)
  assert.equal(textoDeLargo(1500), "1,5 km")
  assert.equal(textoDeLargo(300), "300 m")
})

test("el resumen por tipo", () => {
  assert.equal(resumenDeForma({ tipo: "circle", radio: 300 }).tamano, "Radio 300 m · 28,27 ha")
  assert.equal(resumenDeForma({ tipo: "polygon", puntos: [{ lat: 0, lng: 0 }, { lat: 0, lng: 0.001 }] }).puntos, 2)
})

test("los pasos segun lo marcado", () => {
  assert.equal(pasosDeGeocerca({ tipo: "circle" }).actual, 1)
  assert.equal(pasosDeGeocerca({ tipo: "circle", tieneCentro: true }).actual, 2)
  assert.equal(pasosDeGeocerca({ tipo: "polygon", puntos: 2 }).actual, 1)
  assert.equal(pasosDeGeocerca({ tipo: "polygon", puntos: 3 }).actual, 2)
  assert.equal(pasosDeGeocerca({ tipo: "route", editando: true }).actual, 3)
  assert.deepEqual(pasosDeGeocerca({ tipo: "circle" }).pasos.map((p) => p.texto), ["Haz clic en el centro", "Ajusta el radio", "Revisa y guarda"])
})
