import assert from "node:assert/strict"
import test from "node:test"

import { alcance, duracion, frase, iconoDeTipo, reglaNueva, reglaParaEditar, vigencia } from "./reglaEnLaLista.js"

const TIPOS = new Map([["exceso_velocidad", { rotulo: "Exceso de velocidad" }]])

test("la duración en palabras, y el cero dice que no hay mínimo", () => {
  assert.equal(duracion(0), "Sin mínimo")
  assert.equal(duracion(45), "45 s")
  assert.equal(duracion(300), "5 min")
  assert.equal(duracion(7200), "2 h")
})

test("el alcance concuerda en número", () => {
  assert.equal(alcance({ alcance: "flota" }), "Toda la flota")
  assert.equal(alcance({ alcance: "equipos", equipos: [1] }), "1 vehículo")
  assert.equal(alcance({ alcance: "equipos", equipos: [1, 2] }), "2 vehículos")
})

test("la vigencia: siempre, días y horas", () => {
  assert.equal(vigencia({}), "Siempre")
  assert.equal(vigencia({ diasSemana: [1, 2], horaDesde: "08:00", horaHasta: "18:00" }), "Lun Mar · 08:00–18:00")
})

test("la frase lleva el límite propio", () => {
  const r = { tipo: "exceso_velocidad", parametros: { limite: "propio", limite_kmh: 80 }, duracionMinimaS: 30, alcance: "flota" }
  assert.equal(frase(r, TIPOS), "Avisar por exceso de velocidad sobre 80 km/h de más de 30 s en cualquier vehículo.")
})

test("la regla nueva: el primer tipo listo, nace con 30 s, flota y plataforma", () => {
  const n = reglaNueva([{ tipo: "ralenti" }])
  assert.equal(n.tipo, "ralenti")
  assert.equal(n.duracionMinimaS, 30)
  assert.equal(n.alcance, "flota")
  assert.equal(n.avisaPlataforma, true)
  assert.notEqual(reglaNueva().equipos, reglaNueva().equipos, "cada una con su propia lista")
})

test("editar copia la lista de equipos, no la comparte", () => {
  const r = { id: 1, equipos: [3] }
  const e = reglaParaEditar(r)
  e.equipos.push(4)
  assert.deepEqual(r.equipos, [3])
  assert.equal(iconoDeTipo("nada"), "bell")
})
