import test from "node:test"
import assert from "node:assert/strict"

import { dentroDelHorario, filtrarPorHora, horarioActivo, minutoDelDia } from "./filtroPorHora.js"

// 28-12-2026 en Chile es horario de verano (UTC-3).
const a = (hhmm) => `2026-12-28T${hhmm}:00-03:00`

test("la hora es la de Chile, no la del navegador ni UTC", () => {
  assert.equal(minutoDelDia("2026-12-28T11:30:00Z"), 8 * 60 + 30)
  assert.equal(minutoDelDia(""), null)
  assert.equal(minutoDelDia("basura"), null)
})

test("desde incluido, hasta excluido", () => {
  assert.equal(dentroDelHorario(a("08:00"), "08:00", "18:00"), true)
  assert.equal(dentroDelHorario(a("17:59"), "08:00", "18:00"), true)
  assert.equal(dentroDelHorario(a("18:00"), "08:00", "18:00"), false)
  assert.equal(dentroDelHorario(a("07:59"), "08:00", "18:00"), false)
})

test("cruza la medianoche si desde es mayor que hasta", () => {
  assert.equal(dentroDelHorario(a("23:10"), "22:00", "06:00"), true)
  assert.equal(dentroDelHorario(a("05:59"), "22:00", "06:00"), true)
  assert.equal(dentroDelHorario(a("12:00"), "22:00", "06:00"), false)
})

test("sin las dos horas, o iguales, no filtra", () => {
  assert.equal(horarioActivo("", "18:00"), false)
  assert.equal(horarioActivo("08:00", "08:00"), false)
  const filas = [{ timestamp: a("03:00") }, { timestamp: a("12:00") }]
  assert.equal(filtrarPorHora(filas, "", "").length, 2)
  assert.deepEqual(filtrarPorHora(filas, "08:00", "18:00"), [filas[1]])
})

test("un evento sin hora no entra cuando hay horario", () => {
  assert.equal(dentroDelHorario("", "08:00", "18:00"), false)
})
