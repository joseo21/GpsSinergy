import assert from "node:assert/strict"
import test from "node:test"

import { agruparHistorial, cumplePlazo, filtrarHistorial, ordenar, pagina } from "./sinReporteLista.js"

const DIA = 86400

const equipos = [
  { nombre: "Bravo", clase: "sin-conexion", gravedad: 1, segundosMudo: 2 * 3600, ultimoReporte: "2026-11-11T10:00:00Z" },
  { nombre: "Alfa", clase: "requiere-revision", gravedad: 2, segundosMudo: 3 * DIA, ultimoReporte: "2026-11-08T12:00:00Z" },
  { nombre: "Nuevo", clase: "nunca-reporto", gravedad: 2, segundosMudo: null, ultimoReporte: null },
  { nombre: "Corte", clase: "corte-alimentacion", gravedad: 3, segundosMudo: 40 * 60, ultimoReporte: "2026-11-11T11:20:00Z" },
]

test("el plazo es en dias de 24 h y con >=", () => {
  assert.equal(cumplePlazo(equipos[1], "3"), true, "justo 72 h entra en «3 días o más»")
  assert.equal(cumplePlazo({ segundosMudo: 3 * DIA - 1 }, "3"), false)
  assert.equal(cumplePlazo(equipos[0], ""), true, "sin plazo pasa todo")
})

test("el que nunca reporto no cumple ningun plazo: no se le inventa un silencio", () => {
  for (const clave of ["1", "3", "7", "15"]) assert.equal(cumplePlazo(equipos[2], clave), false)
})

test("la prioridad pone el corte arriba aunque lleve menos tiempo", () => {
  assert.deepEqual(ordenar(equipos).map((e) => e.nombre), ["Corte", "Alfa", "Nuevo", "Bravo"])
})

test("lo que no tiene dato va al final en los dos sentidos", () => {
  assert.deepEqual(ordenar(equipos, "silencio", "desc").map((e) => e.nombre), ["Alfa", "Bravo", "Corte", "Nuevo"])
  assert.deepEqual(ordenar(equipos, "silencio", "asc").map((e) => e.nombre), ["Corte", "Bravo", "Alfa", "Nuevo"])
  assert.equal(ordenar(equipos, "ultimo", "asc").at(-1).nombre, "Nuevo")
})

test("ordenar no muta la lista", () => {
  const copia = [...equipos]
  ordenar(equipos, "equipo")
  assert.deepEqual(equipos, copia)
})

test("la pagina se acota y dice que muestra", () => {
  const lista = Array.from({ length: 23 }, (_, i) => i)
  assert.deepEqual(pagina(lista, 3, 10), { filas: [20, 21, 22], actual: 3, paginas: 3, desde: 21, hasta: 23 })
  assert.equal(pagina(lista, 9, 10).actual, 3, "una pagina que ya no existe cae en la ultima")
  assert.deepEqual(pagina([], 1, 10), { filas: [], actual: 1, paginas: 1, desde: 0, hasta: 0 })
})

test("el historial se agrupa por equipo, con el que volvió más reciente primero", () => {
  const ep = (id, nombre, inicio, fin, duracionS) => ({ id, dbId: Number(id.slice(6)), nombre, patente: "", imei: "1", inicio, fin, duracionS })
  const grupos = agruparHistorial([
    ep("asset-1", "Uno", "2026-11-01T10:00:00Z", "2026-11-01T11:00:00Z", 3600),
    ep("asset-2", "Dos", "2026-11-10T08:00:00Z", "2026-11-10T09:30:00Z", 5400),
    ep("asset-1", "Uno", "2026-11-05T10:00:00Z", "2026-11-05T10:40:00Z", 2400),
  ])
  assert.deepEqual(grupos.map((g) => g.nombre), ["Dos", "Uno"])
  const uno = grupos[1]
  assert.equal(uno.cuantas, 2)
  assert.equal(uno.totalS, 6000)
  assert.equal(uno.masLargaS, 3600)
  assert.equal(uno.ultimaVuelta, "2026-11-05T10:40:00Z", "la última vez que volvió es el fin más nuevo")
  assert.equal(uno.episodios[0].fin, "2026-11-05T10:40:00Z", "los silencios del más nuevo al más viejo")
  assert.deepEqual(agruparHistorial([]), [])
})

test("el historial filtrado: por el dia en que EMPEZO y por MAS de N dias, con «de N en total»", () => {
  const D = 86400
  const ep = (id, inicio, duracionS) => ({ id, dbId: id, nombre: id, inicio, fin: new Date(Date.parse(inicio) + duracionS * 1000).toISOString(), duracionS })
  const episodios = [
    ep("a", "2026-11-01T15:00:00Z", 2 * D),
    ep("a", "2026-11-05T15:00:00Z", 3600),
    // 02:30 UTC del 10 es el 9 a las 23:30 en Chile: cuenta para el 9.
    ep("a", "2026-11-10T02:30:00Z", 3600),
    ep("b", "2026-11-05T15:00:00Z", D),
  ]
  const todos = filtrarHistorial(episodios)
  assert.deepEqual(todos.map((g) => [g.id, g.cuantas, g.enTotal]), [["a", 3, 3], ["b", 1, 1]])

  const largos = filtrarHistorial(episodios, { minDias: 1 })
  assert.deepEqual(largos.map((g) => [g.id, g.cuantas, g.enTotal]), [["a", 1, 3]], "exactamente un dia NO es mas de un dia")

  const del9 = filtrarHistorial(episodios, { desde: "2026-11-09", hasta: "2026-11-09" })
  assert.deepEqual(del9.map((g) => [g.id, g.cuantas]), [["a", 1]], "el dia es el de Chile")
})
