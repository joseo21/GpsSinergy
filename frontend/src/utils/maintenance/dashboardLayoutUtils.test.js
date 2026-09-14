import assert from "node:assert/strict"
import test from "node:test"

import { movePanel, sanitizePanelOrder } from "./dashboardLayoutUtils.js"

const PANELES = ["proyeccion", "cobertura", "ritmo", "criterio", "costos"]

test("respeta el orden que el usuario guardo", () => {
  const guardado = ["costos", "ritmo", "proyeccion", "cobertura", "criterio"]

  assert.deepEqual(sanitizePanelOrder(guardado, PANELES), guardado)
})

test("un panel nuevo aparece al final en vez de no aparecer nunca", () => {
  // El orden se guardo cuando el tablero tenia cuatro paneles.
  const viejo = ["costos", "ritmo", "proyeccion", "cobertura"]

  assert.deepEqual(sanitizePanelOrder(viejo, PANELES), [...viejo, "criterio"])
})

test("un panel que ya no existe se descarta sin romper el resto", () => {
  const conFantasma = ["costos", "grafico-que-borramos", "ritmo"]

  assert.deepEqual(sanitizePanelOrder(conFantasma, PANELES), [
    "costos",
    "ritmo",
    "proyeccion",
    "cobertura",
    "criterio",
  ])
})

test("sin nada guardado sale el orden de fabrica", () => {
  assert.deepEqual(sanitizePanelOrder(null, PANELES), PANELES)
  assert.deepEqual(sanitizePanelOrder("cualquier cosa", PANELES), PANELES)
  assert.deepEqual(sanitizePanelOrder([], PANELES), PANELES)
})

test("un duplicado guardado no duplica el panel en pantalla", () => {
  const repetido = ["costos", "costos", "ritmo"]
  const resultado = sanitizePanelOrder(repetido, PANELES)

  assert.equal(new Set(resultado).size, resultado.length)
  assert.equal(resultado.length, PANELES.length)
})

test("mover corre el panel y deja el resto en su orden relativo", () => {
  assert.deepEqual(movePanel(PANELES, "costos", 0), [
    "costos",
    "proyeccion",
    "cobertura",
    "ritmo",
    "criterio",
  ])
  assert.deepEqual(movePanel(PANELES, "proyeccion", 2), [
    "cobertura",
    "ritmo",
    "proyeccion",
    "criterio",
    "costos",
  ])
})

test("mover fuera de la lista no hace nada", () => {
  assert.deepEqual(movePanel(PANELES, "proyeccion", -1), PANELES)
  assert.deepEqual(movePanel(PANELES, "costos", 9), PANELES)
  assert.deepEqual(movePanel(PANELES, "inventado", 1), PANELES)
})
