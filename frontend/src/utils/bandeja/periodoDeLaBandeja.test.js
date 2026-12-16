import { strict as assert } from "node:assert"
import { test } from "node:test"

import { atajoDeLasFechas, diaDeChile, errorDelPeriodo, fechasDelAtajo } from "./periodoDeLaBandeja.js"

// 16-12-2026 01:30 UTC son las 22:30 del 15 en Chile (verano, UTC-3).
const tarde = new Date("2026-12-16T01:30:00Z")

test("el dia es el de Chile, no el UTC", () => {
  assert.equal(diaDeChile(tarde), "2026-12-15")
  assert.equal(diaDeChile(new Date("2026-12-16T03:30:00Z")), "2026-12-16")
})

test("los atajos llenan Desde y Hasta", () => {
  assert.deepEqual(fechasDelAtajo("hoy", tarde), { desde: "2026-12-15", hasta: "2026-12-15" })
  assert.deepEqual(fechasDelAtajo("ayer", tarde), { desde: "2026-12-14", hasta: "2026-12-14" })
  assert.deepEqual(fechasDelAtajo("7dias", tarde), { desde: "2026-12-09", hasta: "2026-12-15" })
  assert.deepEqual(fechasDelAtajo("mes", tarde), { desde: "2026-12-01", hasta: "2026-12-15" })
  assert.deepEqual(fechasDelAtajo("all", tarde), { desde: "", hasta: "" })
  // Ayer del 1 de enero es el 31 de diciembre.
  assert.deepEqual(fechasDelAtajo("ayer", new Date("2027-01-01T15:00:00Z")), { desde: "2026-12-31", hasta: "2026-12-31" })
})

test("unas fechas a mano son «Personalizado», salvo que calcen con un atajo", () => {
  assert.equal(atajoDeLasFechas("2026-12-09", "2026-12-15", tarde), "7dias")
  assert.equal(atajoDeLasFechas("2026-12-10", "2026-12-15", tarde), "personalizado")
  assert.equal(atajoDeLasFechas("", "", tarde), "all")
})

test("los errores dicen por que", () => {
  assert.equal(errorDelPeriodo("2026-12-15", "2026-12-15"), "")
  assert.match(errorDelPeriodo("2026-12-16", "2026-12-15"), /anterior/)
  assert.match(errorDelPeriodo("2026-01-01", "2026-12-15"), /hasta 92 días \(son 349\)/)
  assert.equal(errorDelPeriodo("2026-09-15", "2026-12-15"), "")
})
