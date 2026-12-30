import { strict as assert } from "node:assert"
import { test } from "node:test"

import { isoAChileno, leerFechaChilena, semanasDelMes } from "./fechaChilena.js"

test("se muestra dd-mm-aaaa", () => {
  assert.equal(isoAChileno("2026-12-17"), "17-12-2026")
  assert.equal(isoAChileno(""), "")
})

test("se escribe de varias formas y vale AAAA-MM-DD", () => {
  for (const t of ["17-12-2026", "17/12/2026", "17.12.2026", "17122026", "2026-12-17", " 17-12-2026 "])
    assert.equal(leerFechaChilena(t).iso, "2026-12-17", t)
  assert.equal(leerFechaChilena("1-2-2026").iso, "2026-02-01")
})

test("lo que no es una fecha lo dice, sin marcar error a medio escribir", () => {
  assert.deepEqual(leerFechaChilena("17-12"), { iso: "", error: "Escribe la fecha como dd-mm-aaaa", completo: false })
  assert.equal(leerFechaChilena("31-02-2026").error, "Esa fecha no existe")
  assert.equal(leerFechaChilena("12-17-2026").error, "Esa fecha no existe", "mm-dd no se acepta")
  assert.equal(leerFechaChilena("").iso, "")
})

test("respeta el minimo y el maximo, en palabras chilenas", () => {
  assert.equal(leerFechaChilena("01-12-2026", { min: "2026-12-05" }).error, "No puede ser antes del 05-12-2026")
  assert.equal(leerFechaChilena("31-12-2026", { max: "2026-12-17" }).error, "No puede ser después del 17-12-2026")
})

test("el calendario empieza el lunes", () => {
  const s = semanasDelMes(2026, 12) // el 1 de diciembre de 2026 es martes
  assert.deepEqual(s[0].slice(0, 2), [null, "2026-12-01"])
  assert.equal(s.flat().filter(Boolean).length, 31)
})

test("los guiones se ponen solos al escribir (30-12-2026)", async () => {
  const { conGuionesAlEscribir: g } = await import("./fechaChilena.js")
  assert.equal(g("1"), "1")
  assert.equal(g("17"), "17-")
  assert.equal(g("171"), "17-1")
  assert.equal(g("1712"), "17-12-")
  assert.equal(g("17122026"), "17-12-2026")
  assert.equal(g("17-12-2026"), "17-12-2026")
  assert.equal(g("2026-12-17"), "2026-12-17", "pegada en ISO queda igual")
  assert.equal(g("17/12/2026"), "17/12/2026", "con barras queda igual")
  assert.equal(g(""), "")
})
