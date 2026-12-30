import assert from "node:assert/strict"
import test from "node:test"

import { dentroDelHorario, recortarViajes, ventanasDelPeriodo } from "./ventanaHoraria.js"

test("sin horario no hay ventanas; 08:00 a 18:00 es una por dia, en hora de Chile", () => {
  assert.equal(ventanasDelPeriodo({ desde: "2026-12-29", hasta: "2026-12-30", horaDesde: "", horaHasta: "" }), null)
  const v = ventanasDelPeriodo({ desde: "2026-12-29", hasta: "2026-12-30", horaDesde: "08:00", horaHasta: "18:00" })
  assert.equal(v.length, 2)
  assert.equal(new Date(v[0].inicio).toISOString(), "2026-12-29T11:00:00.000Z") // verano, UTC-3
  assert.equal(new Date(v[1].fin).toISOString(), "2026-12-30T21:00:00.000Z")
  assert.equal(dentroDelHorario("2026-12-30T20:59:00Z", "08:00", "18:00"), true)
  assert.equal(dentroDelHorario("2026-12-30T21:00:00Z", "08:00", "18:00"), false)
})

test("cruzando la medianoche: 22:00 a 06:00, tambien la noche anterior al primer dia", () => {
  const v = ventanasDelPeriodo({ desde: "2026-12-30", hasta: "2026-12-30", horaDesde: "22:00", horaHasta: "06:00" })
  assert.deepEqual(v.map((x) => [new Date(x.inicio).toISOString(), new Date(x.fin).toISOString()]), [
    ["2026-12-30T01:00:00.000Z", "2026-12-30T09:00:00.000Z"],
    ["2026-12-31T01:00:00.000Z", "2026-12-31T09:00:00.000Z"],
  ])
})

test("los tramos se recortan a cada ventana y el resumen se rehace", () => {
  const v = ventanasDelPeriodo({ desde: "2026-12-30", hasta: "2026-12-30", horaDesde: "08:00", horaHasta: "12:00" })
  const viajes = {
    tramos: [
      { tipo: "detencion", inicio: "2026-12-30T03:00:00Z", fin: "2026-12-30T12:00:00Z", duracionS: 32400 },  // 00:00-09:00
      { tipo: "viaje", inicio: "2026-12-30T12:00:00Z", fin: "2026-12-30T14:00:00Z", duracionS: 7200, km: 100 }, // 09:00-11:00
      { tipo: "detencion", inicio: "2026-12-30T14:00:00Z", fin: "2026-12-30T18:00:00Z", duracionS: 14400 },  // 11:00-15:00
      { tipo: "viaje", inicio: "2026-12-30T19:00:00Z", fin: "2026-12-30T20:00:00Z", duracionS: 3600, km: 40 },  // fuera
    ],
    resumen: [{ segundosEnMarcha: 10800, segundosDetenido: 46800 }],
  }
  const r = recortarViajes(viajes, v)
  assert.deepEqual(r.tramos.map((t) => t.duracionS), [3600, 7200, 3600])
  assert.equal(r.tramos[0].viene, true)
  assert.equal(r.tramos[2].sigue, true)
  assert.equal(r.tramos[1].km, 100)
  assert.deepEqual(r.resumen, [{ segundosEnMarcha: 7200, segundosDetenido: 7200 }])
  assert.equal(recortarViajes(viajes, null), viajes)
})
