import assert from "node:assert/strict"
import test from "node:test"

import { celdaDeUltimoReporte,
  formatLastReportLabel,
  formatLastReportTitle,
  getLastReportTime,
} from "./lastReportLabel.js"

// 23-09-2026 14:30 en Chile (UTC-3 en horario de verano) = 17:30 UTC.
const AHORA = new Date("2026-09-23T17:30:00Z")

test("un reporte de hoy muestra solo la hora", () => {
  assert.equal(formatLastReportLabel("2026-09-23T14:03:11Z", { ahora: AHORA }), "11:03:11")
})

test("uno de ayer lo dice con palabras", () => {
  assert.equal(formatLastReportLabel("2026-09-22T14:03:11Z", { ahora: AHORA }), "Ayer 11:03")
})

test("mas atras, la fecha sin ano", () => {
  assert.equal(formatLastReportLabel("2026-09-20T14:03:11Z", { ahora: AHORA }), "20-09 11:03")
})

test("de otro ano, la fecha con ano", () => {
  assert.equal(formatLastReportLabel("2025-09-20T14:03:11Z", { ahora: AHORA }), "20-09-2025")
})

test("el 31 de diciembre de otro ano no se confunde con este", () => {
  // Mismo dia y mes que no, pero sobre todo: ano distinto manda sobre todo
  // lo demas. Sin el corte por ano, un reporte del 23-09 del ano pasado
  // diria "hoy".
  assert.equal(formatLastReportLabel("2025-09-23T14:03:11Z", { ahora: AHORA }), "23-09-2025")
})

test("las 22:00 del lunes en Chile son del lunes, no del martes", () => {
  /*
   * Es el caso que motivo fijar la zona. 2026-09-21 22:00 en Santiago es
   * 2026-09-22T01:00Z. Mirandolo el martes 22 a las 09:00 de Chile tiene
   * que decir "Ayer", no "hoy": para el operador eso paso anoche.
   */
  const martesEnChile = new Date("2026-09-22T12:00:00Z") // 09:00 en Santiago
  assert.equal(
    formatLastReportLabel("2026-09-22T01:00:00Z", { ahora: martesEnChile }),
    "Ayer 22:00",
  )
})

test("medianoche en Chile no sale como 24", () => {
  // 2026-09-23T03:00Z son las 00:00 del 23 en Santiago.
  assert.equal(formatLastReportLabel("2026-09-23T03:00:00Z", { ahora: AHORA }), "00:00:00")
})

test("el tooltip nunca es relativo", () => {
  assert.equal(formatLastReportTitle("2026-09-23T14:03:11Z"), "23-09-2026 11:03:11")
  assert.equal(formatLastReportTitle("2025-01-05T03:07:09Z"), "05-01-2025 00:07:09")
})

test("sin dato no se inventa una hora", () => {
  assert.equal(formatLastReportLabel(null, { ahora: AHORA }), "-")
  assert.equal(formatLastReportLabel("no es una fecha", { ahora: AHORA }), "-")
  assert.equal(formatLastReportTitle(undefined), "-")
})

test("ordenar usa el instante real y no la etiqueta", () => {
  const ayerTarde = { timestamp: "2026-09-23T02:50:00Z" } // Ayer 23:50 en Chile
  const hoyTemprano = { timestamp: "2026-09-23T11:12:00Z" } // 08:12 hoy

  assert.ok(getLastReportTime(ayerTarde) < getLastReportTime(hoyTemprano))
  // Y por texto daria lo contrario, que es el defecto que se corrige:
  assert.ok(
    formatLastReportLabel(ayerTarde.timestamp, { ahora: AHORA }) >
      formatLastReportLabel(hoyTemprano.timestamp, { ahora: AHORA }),
  )
})

test("se aceptan los distintos nombres del campo", () => {
  assert.equal(getLastReportTime({ lastReport: "2026-09-23T14:00:00Z" }), 1790172000000)
  assert.equal(getLastReportTime({}), null)
})

test("la celda de Flota: fecha, hora y antiguedad, con el color del terminal", () => {
  const ahora = new Date("2026-12-28T17:10:00Z") // 14:10 en Chile (verano)
  assert.deepEqual(celdaDeUltimoReporte("2026-12-28T17:05:00Z", { ahora }), { texto: "28-12-2026 14:05 · hace 5 min", nivel: "normal" })
  assert.equal(celdaDeUltimoReporte("2026-12-28T15:00:00Z", { ahora }).nivel, "ambar")
  assert.deepEqual(celdaDeUltimoReporte("2026-12-25T17:05:00Z", { ahora }), { texto: "25-12-2026 14:05 · hace 3 días", nivel: "rojo" })
  assert.equal(celdaDeUltimoReporte(null, { ahora }), null)
})
