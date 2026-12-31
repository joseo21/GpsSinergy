import assert from "node:assert/strict"
import test from "node:test"

import { colocarEtiquetas, preferenciaValida, textoDeEtiqueta } from "./etiquetasDelMapa.js"

test("el texto: nombre, patente o nombre y velocidad (sin velocidad offline)", () => {
  const a = { vehiculo: "Camión 7", patente: "ABCD11", speed: 61.4, estado: "en-ruta" }
  assert.equal(textoDeEtiqueta(a, "nombre"), "Camión 7")
  assert.equal(textoDeEtiqueta(a, "patente"), "ABCD11")
  assert.equal(textoDeEtiqueta({ vehiculo: "Sin patente" }, "patente"), "Sin patente")
  assert.equal(textoDeEtiqueta(a, "nombre-velocidad"), "Camión 7 · 61 km/h")
  assert.equal(textoDeEtiqueta({ ...a, estado: "offline" }, "nombre-velocidad"), "Camión 7")
})

test("la preferencia se completa y valida", () => {
  assert.deepEqual(preferenciaValida(null), { mostrar: true, que: "nombre", tamano: "mediana", estilo: "clara" })
  assert.deepEqual(preferenciaValida({ mostrar: false, que: "x", tamano: "grande", estilo: "halo" }), { mostrar: false, que: "nombre", tamano: "grande", estilo: "halo" })
})

test("no se enciman, el elegido va siempre y con poco zoom solo el elegido", () => {
  const items = [
    { id: "a", punto: { x: 100, y: 100 }, texto: "Camión 1" },
    { id: "b", punto: { x: 105, y: 102 }, texto: "Camión 2", elegido: true },
    { id: "c", punto: { x: 400, y: 100 }, texto: "Camión 3" },
  ]
  assert.deepEqual(colocarEtiquetas(items, { zoom: 14 }).map((x) => x.id), ["b", "c"])
  assert.deepEqual(colocarEtiquetas(items, { zoom: 6 }).map((x) => x.id), ["b"])
  // Un grupo debajo de «c» la oculta.
  assert.deepEqual(colocarEtiquetas(items, { zoom: 14, obstaculos: [{ x: 380, y: 120, ancho: 40, alto: 40 }] }).map((x) => x.id), ["b"])
})
