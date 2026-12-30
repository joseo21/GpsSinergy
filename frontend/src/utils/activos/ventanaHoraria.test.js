import assert from "node:assert/strict"
import test from "node:test"

import { dentroDeVentanas, errorDeVentana, hayFiltroDeHora, recortarViajes, ventanasDelPeriodo } from "./ventanaHoraria.js"

test("00:00 a 23:59 (o vacio) no filtra; otra hora es una ventana continua en hora de Chile", () => {
  assert.equal(hayFiltroDeHora("", ""), false)
  assert.equal(hayFiltroDeHora("00:00", "23:59"), false)
  assert.equal(ventanasDelPeriodo({ desde: "2026-12-29", hasta: "2026-12-30", horaDesde: "00:00", horaHasta: "23:59" }), null)
  const v = ventanasDelPeriodo({ desde: "2026-12-29", hasta: "2026-12-30", horaDesde: "08:00", horaHasta: "12:00" })
  assert.equal(v.length, 1)
  assert.equal(new Date(v[0].inicio).toISOString(), "2026-12-29T11:00:00.000Z") // verano, UTC-3
  assert.equal(new Date(v[0].fin).toISOString(), "2026-12-30T15:01:00.000Z")   // 12:00 incluido
  assert.equal(dentroDeVentanas("2026-12-29T20:00:00Z", v), true, "el medio del periodo entra entero")
  assert.equal(dentroDeVentanas("2026-12-29T10:59:59Z", v), false)
  assert.equal(dentroDeVentanas("2026-12-30T15:00:59Z", v), true)
  assert.equal(dentroDeVentanas("2026-12-30T15:01:00Z", v), false)
  assert.equal(errorDeVentana({ desde: "2026-12-30", hasta: "2026-12-30", horaDesde: "12:00", horaHasta: "08:00" }), "La fecha y hora «Hasta» tiene que ser posterior a «Desde».")
})

test("los tramos se recortan a la ventana y el resumen se rehace", () => {
  const v = ventanasDelPeriodo({ desde: "2026-12-30", hasta: "2026-12-30", horaDesde: "08:00", horaHasta: "11:59" })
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
  assert.deepEqual(r.resumen, [{ segundosEnMarcha: 7200, segundosDetenido: 7200 }])
  assert.equal(recortarViajes(viajes, null), viajes)
})
