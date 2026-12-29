import test from "node:test"
import assert from "node:assert/strict"

import { alternarActivo, claveDeActivosEnMapa, eleccionDesde, normalizarEleccion, ponerVarios, seVe, SIN_ELECCION } from "./activosEnElMapa.js"

const todos = ["asset-1", "asset-2", "asset-3", "asset-4"]

test("sin eleccion se ven todos", () => {
  assert.equal(seVe(null, "asset-1"), true)
  assert.equal(seVe(SIN_ELECCION, "asset-9"), true)
})

test("esconder uno guarda la lista corta de ocultos, con ids desnudos", () => {
  const e = alternarActivo(SIN_ELECCION, todos, "asset-2")
  assert.deepEqual(e, { modo: "ocultos", ids: ["2"] })
  assert.equal(seVe(e, "asset-2"), false)
  assert.equal(seVe(e, "asset-1"), true)
  // Un activo nuevo entra visible.
  assert.equal(seVe(e, "asset-7"), true)
})

test("ocultar todos y mostrar uno guarda la lista corta de visibles", () => {
  const nada = ponerVarios(SIN_ELECCION, todos, todos, false)
  assert.deepEqual(nada, { modo: "visibles", ids: [] })
  const uno = alternarActivo(nada, todos, "asset-3")
  assert.deepEqual(uno, { modo: "visibles", ids: ["3"] })
  assert.equal(seVe(uno, "asset-7"), false)
})

test("volver a mostrar todos deja la eleccion vacia", () => {
  const e = alternarActivo(alternarActivo(SIN_ELECCION, todos, "asset-1"), todos, "asset-1")
  assert.deepEqual(e, SIN_ELECCION)
  assert.deepEqual(eleccionDesde(todos, todos), SIN_ELECCION)
})

test("lo guardado mal no rompe nada, y la clave cumple el formato de la API", () => {
  assert.deepEqual(normalizarEleccion("basura"), SIN_ELECCION)
  assert.deepEqual(normalizarEleccion({ modo: "x", ids: ["asset-2", "2", null] }), { modo: "ocultos", ids: ["2"] })
  assert.match(claveDeActivosEnMapa("company-001"), /^[a-z0-9][a-z0-9._-]{0,63}$/)
})
