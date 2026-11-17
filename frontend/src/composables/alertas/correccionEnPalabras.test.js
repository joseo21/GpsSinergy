import assert from "node:assert/strict"
import { test } from "node:test"

import { correccionEnPalabras } from "./useAlertas.js"

/*
 * Las tres correcciones del nocturno (migración 0060) se explican distinto:
 * «la duración cambió», «la hora cambió» y «había otra alerta del mismo
 * evento» mandan a entender cosas distintas a quien la atendió ayer.
 */

test("la de siempre: la duración", () => {
  assert.equal(
    correccionEnPalabras({ motivo: "duracion", duracionAnteriorS: 120, duracionS: 600 }),
    "Duración corregida de 2 min a 10 min al rehacer el día",
  )
})

test("sin motivo (filas de antes de la 0060) sigue siendo la duración", () => {
  assert.match(correccionEnPalabras({ duracionAnteriorS: 30, duracionS: 90 }), /^Duración corregida/)
})

test("reubicada: dice la hora nueva y la que decía", () => {
  const t = correccionEnPalabras({
    motivo: "inicio",
    inicio: "2026-10-26T15:51:00Z",
    inicioAnterior: "2026-10-26T15:46:59Z",
  })
  assert.match(t, /12:51:00/)
  assert.match(t, /12:46:59/)
  assert.match(t, /llegó un dato/)
})

test("fundida: dice que había otra del mismo evento y que sus atenciones vinieron", () => {
  const t = correccionEnPalabras({ motivo: "fusion", inicioAnterior: "2026-10-26T15:46:59Z" })
  assert.match(t, /otra alerta del mismo evento/)
  assert.match(t, /12:46:59/)
  assert.match(t, /atenciones/)
})
