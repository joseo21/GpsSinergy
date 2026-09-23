import assert from "node:assert/strict"
import test from "node:test"

import { formatBatteryLevel, formatOfflineDuration } from "./offlineDuration.js"

test("la unidad se elige por la magnitud", () => {
  assert.equal(formatOfflineDuration(45 * 60), "45 min")
  assert.equal(formatOfflineDuration(18 * 3600), "18 horas")
  assert.equal(formatOfflineDuration(3 * 86400), "3 días")
})

test("una sola hora y un solo dia no se dicen en plural", () => {
  assert.equal(formatOfflineDuration(3600), "1 hora")
  assert.equal(formatOfflineDuration(86400), "1 día")
})

test("con pocas horas los minutos importan; con muchas, no", () => {
  assert.equal(formatOfflineDuration(2 * 3600 + 40 * 60), "2 h 40 min")
  assert.equal(formatOfflineDuration(19 * 3600 + 12 * 60), "19 horas")
})

test("sin dato no se inventa una duracion", () => {
  assert.equal(formatOfflineDuration(null), "-")
  assert.equal(formatOfflineDuration(undefined), "-")
  assert.equal(formatOfflineDuration("no es un numero"), "-")
})

test("la bateria se compara contra la del propio equipo, sin inventar una escala", () => {
  /*
   * Sin porcentaje a proposito: en litio 3,41 V de 4,15 es un 82 % lineal
   * y una bateria casi vacia, porque la curva de descarga es plana. Lo
   * unico afirmable sin saber la quimica es si tenia lo de siempre o
   * menos -- y eso ya separa los dos casos que importan.
   */
  assert.equal(formatBatteryLevel(3.41, 4.15).nivel, "por-debajo")
  assert.equal(formatBatteryLevel(7.63, 7.7).nivel, "habitual")
  assert.match(formatBatteryLevel(3.41, 4.15).texto, /3,41 V de 4,15 V habituales/)
})

test("sin historial se muestra el voltaje y no se clasifica", () => {
  const r = formatBatteryLevel(3.41, null)
  assert.equal(r.nivel, null)
  assert.equal(r.texto, "3,41 V")
})

test("sin bateria no se inventa un nivel", () => {
  assert.deepEqual(formatBatteryLevel(null, 4.15), { texto: "-", nivel: null })
})
