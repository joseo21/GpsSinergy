import { test } from "node:test"
import assert from "node:assert/strict"

import {
  coincide,
  cuentaDelGrupo,
  geocercasDeLaClase,
  gruposFiltrados,
  idsVigilados,
  resumenDeLaSeleccion,
} from "./geocercasSelector.js"

const GEOCERCAS = [
  { id: 1, nombre: "Bodega Temuco", esArea: true, grupos: [10] },
  { id: 2, nombre: "Patio Osorno", esArea: true, grupos: [10, 11] },
  { id: 3, nombre: "Planta Valdivia", esArea: true, grupos: [] },
  { id: 4, nombre: "Ruta 5 Sur", esArea: false, grupos: [10] },
  { id: 5, nombre: "Ruta 9", esArea: false, grupos: [] },
]

const GRUPOS = [
  { id: 10, nombre: "Bodegas", areas: 2, rutas: 1 },
  { id: 11, nombre: "Zona sur", areas: 1, rutas: 0 },
]

test("el buscador ignora tildes y mayúsculas", () => {
  assert.ok(coincide("Bodega Temuco", "bodegá"))
  assert.ok(coincide("Bodega Temuco", ""))
  assert.ok(!coincide("Bodega Temuco", "patio"))
})

test("la lista ofrece SOLO la clase de la regla", () => {
  assert.deepEqual(
    geocercasDeLaClase(GEOCERCAS, "areas").map((g) => g.id),
    [1, 2, 3],
  )
  assert.deepEqual(
    geocercasDeLaClase(GEOCERCAS, "rutas").map((g) => g.id),
    [4, 5],
  )
})

test("y el buscador se aplica dentro de la clase", () => {
  assert.deepEqual(
    geocercasDeLaClase(GEOCERCAS, "areas", "o").map((g) => g.id),
    [1, 2],
  )
  assert.deepEqual(gruposFiltrados(GRUPOS, "sur").map((g) => g.id), [11])
})

test("un grupo cuenta lo de la clase, no la suma", () => {
  // «14» sin decir que son 12 áreas y 2 rutas promete doce cuando la
  // regla es de rutas.
  assert.equal(cuentaDelGrupo(GRUPOS[0], "areas"), 2)
  assert.equal(cuentaDelGrupo(GRUPOS[0], "rutas"), 1)
  assert.equal(cuentaDelGrupo(GRUPOS[1], "rutas"), 0)
  assert.equal(cuentaDelGrupo(undefined, "areas"), 0)
})

test("LO QUE SE CUENTA NO SE CUENTA DOS VECES", () => {
  // Patio Osorno está en los dos grupos y además elegida a mano: una
  // sola vez. Es la razón por la que el endpoint manda a qué grupos
  // pertenece cada geocerca.
  const ids = idsVigilados({
    geocercas: GEOCERCAS,
    elegidas: [2, 3],
    gruposElegidos: [10, 11],
    clase: "areas",
  })
  assert.deepEqual([...ids].sort((a, b) => a - b), [1, 2, 3])
})

test("un grupo con rutas no aporta nada a una regla de áreas", () => {
  const ids = idsVigilados({
    geocercas: GEOCERCAS,
    elegidas: [],
    gruposElegidos: [10],
    clase: "rutas",
  })
  assert.deepEqual([...ids], [4])
})

test("una elegida de la otra clase se ignora", () => {
  // La clase manda: marcar una ruta y después pasar la regla a áreas no
  // puede dejar la ruta adentro, porque el servidor la rechazaría.
  const ids = idsVigilados({
    geocercas: GEOCERCAS,
    elegidas: [4],
    gruposElegidos: [],
    clase: "areas",
  })
  assert.equal(ids.size, 0)
})

test("el contador dice UN número y de dónde sale", () => {
  const r = resumenDeLaSeleccion({
    geocercas: GEOCERCAS,
    elegidas: [3],
    gruposElegidos: [10],
    clase: "areas",
    grupos: GRUPOS,
  })
  assert.equal(r.total, 3)
  assert.equal(r.grupos, 1)
  assert.equal(r.sueltas, 1)
  assert.deepEqual(r.ids, [1, 2, 3])
  assert.match(r.texto, /^3 áreas: el grupo Bodegas y 1 elegida aparte$/)
})

test("sin nada elegido el contador no dice nada", () => {
  const r = resumenDeLaSeleccion({
    geocercas: GEOCERCAS,
    elegidas: [],
    gruposElegidos: [],
    clase: "areas",
    grupos: GRUPOS,
  })
  assert.equal(r.total, 0)
  assert.equal(r.texto, "")
})

test("una sola geocerca va en singular", () => {
  const r = resumenDeLaSeleccion({
    geocercas: GEOCERCAS,
    elegidas: [3],
    gruposElegidos: [],
    clase: "areas",
    grupos: GRUPOS,
  })
  assert.match(r.texto, /^1 área: 1 elegida aparte$/)
})

test("dos grupos se nombran los dos", () => {
  const r = resumenDeLaSeleccion({
    geocercas: GEOCERCAS,
    elegidas: [],
    gruposElegidos: [10, 11],
    clase: "areas",
    grupos: GRUPOS,
  })
  assert.equal(r.total, 2)
  assert.match(r.texto, /2 grupos \(Bodegas, Zona sur\)/)
})
