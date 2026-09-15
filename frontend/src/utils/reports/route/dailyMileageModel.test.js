import assert from "node:assert/strict"
import test from "node:test"

import { buildDailyMileageModel, buildDayColumns } from "./dailyMileageModel.js"

/* Un punto por dia, corrido `metros` hacia el este. */
const punto = (dia, hora, metros) => ({
  timestamp: `2026-09-${String(dia).padStart(2, "0")}T${String(hora).padStart(2, "0")}:00:00`,
  lat: -33.45,
  lng: -70.66 + metros / 92800,
  speed: 40,
})

test("arma una columna por dia del periodo", () => {
  const dias = buildDayColumns("2026-09-10", "2026-09-14")

  assert.deepEqual(
    dias.map((dia) => dia.label),
    ["10/09", "11/09", "12/09", "13/09", "14/09"],
  )
})

test("un periodo al reves no devuelve columnas", () => {
  assert.deepEqual(buildDayColumns("2026-09-14", "2026-09-10"), [])
  assert.deepEqual(buildDayColumns("", ""), [])
})

test("un periodo larguisimo se corta: mas de 31 columnas no se leen", () => {
  assert.equal(buildDayColumns("2026-01-01", "2026-12-31").length, 31)
})

test("los dias sin movimiento salen en cero, no faltan", () => {
  const historial = {
    1: [punto(10, 8, 0), punto(10, 9, 5000), punto(12, 8, 5000), punto(12, 9, 8000)],
  }
  const modelo = buildDailyMileageModel({
    assets: [{ id: "1", patente: "ABCD12" }],
    getReportsForAsset: (activo) => historial[activo.id],
    dateFrom: "2026-09-10",
    dateTo: "2026-09-12",
  })

  const fila = modelo.rows[0]

  assert.equal(fila.kmPerDay.length, 3)
  assert.ok(fila.kmPerDay[0] > 4 && fila.kmPerDay[0] < 6, `dia 10: ${fila.kmPerDay[0]}`)
  assert.equal(fila.kmPerDay[1], 0)
  assert.ok(fila.kmPerDay[2] > 2 && fila.kmPerDay[2] < 4, `dia 12: ${fila.kmPerDay[2]}`)
})

test("ordena por lo que mas anduvo y calcula la barra contra ese", () => {
  const historial = {
    1: [punto(10, 8, 0), punto(10, 9, 10000)],
    2: [punto(10, 8, 0), punto(10, 9, 5000)],
    3: [],
  }
  const modelo = buildDailyMileageModel({
    assets: [
      { id: "2", patente: "MEDIO" },
      { id: "1", patente: "MAXIMO" },
      { id: "3", patente: "QUIETO" },
    ],
    getReportsForAsset: (activo) => historial[activo.id],
    dateFrom: "2026-09-10",
    dateTo: "2026-09-10",
  })

  assert.deepEqual(
    modelo.rows.map((fila) => fila.label),
    ["MAXIMO", "MEDIO", "QUIETO"],
  )
  assert.equal(modelo.rows[0].share, 1)
  assert.ok(modelo.rows[1].share > 0.4 && modelo.rows[1].share < 0.6)
  assert.equal(modelo.rows[2].share, 0)
})

test("distingue el que no se movio del que no reporto", () => {
  const modelo = buildDailyMileageModel({
    assets: [
      { id: "1", patente: "REPORTA" },
      { id: "2", patente: "MUDO" },
    ],
    getReportsForAsset: (activo) => (activo.id === "1" ? [punto(10, 8, 0), punto(10, 9, 0)] : []),
    dateFrom: "2026-09-10",
    dateTo: "2026-09-10",
  })

  const reporta = modelo.rows.find((fila) => fila.label === "REPORTA")
  const mudo = modelo.rows.find((fila) => fila.label === "MUDO")

  assert.equal(reporta.reported, true)
  assert.equal(mudo.reported, false)
  // Los dos hicieron 0 km, pero por razones distintas.
  assert.equal(reporta.totalKm, 0)
  assert.equal(mudo.totalKm, 0)
})

test("los totales describen la flota entera", () => {
  const historial = {
    1: [punto(10, 8, 0), punto(10, 9, 10000)],
    2: [],
  }
  const modelo = buildDailyMileageModel({
    assets: [
      { id: "1", patente: "A" },
      { id: "2", patente: "B" },
    ],
    getReportsForAsset: (activo) => historial[activo.id],
    dateFrom: "2026-09-10",
    dateTo: "2026-09-11",
  })

  assert.equal(modelo.totals.assets, 2)
  assert.equal(modelo.totals.withoutMovement, 1)
  assert.equal(modelo.totals.days, 2)
  assert.ok(modelo.totals.totalKm > 9 && modelo.totals.totalKm < 11)
  assert.equal(
    Math.round(modelo.totals.averageKm * 100) / 100,
    Math.round((modelo.totals.totalKm / 2) * 100) / 100,
  )
})
