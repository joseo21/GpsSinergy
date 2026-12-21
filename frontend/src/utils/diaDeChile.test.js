import assert from "node:assert/strict"
import { test } from "node:test"

import { finDelDiaDeChile, inicioDelDiaDeChile } from "./diaDeChile.js"

const iso = (d) => d && d.toISOString()

test("un dia de verano (UTC-3) y uno de invierno (UTC-4)", () => {
  assert.equal(iso(inicioDelDiaDeChile("2026-12-20")), "2026-12-20T03:00:00.000Z")
  assert.equal(iso(finDelDiaDeChile("2026-12-20")), "2026-12-21T03:00:00.000Z", "incluye de 21:00 a 23:59")
  assert.equal(iso(inicioDelDiaDeChile("2026-07-15")), "2026-07-15T04:00:00.000Z")
})

test("los cambios de hora: 23 y 25 horas", () => {
  // 06-09-2026: a las 00:00 se adelanta a la 01:00 -> el dia empieza a la 01:00 (UTC-3)
  const inicioSep = inicioDelDiaDeChile("2026-09-06")
  assert.equal(iso(inicioSep), "2026-09-06T04:00:00.000Z")
  assert.equal((finDelDiaDeChile("2026-09-06") - inicioSep) / 3600000, 23)
  // 05-04-2026: a las 00:00 vuelve a las 23:00 del dia anterior -> 25 horas el sabado
  assert.equal((finDelDiaDeChile("2026-04-04") - inicioDelDiaDeChile("2026-04-04")) / 3600000, 25)
})

test("no depende de la zona del navegador ni acepta lo que no es una fecha", () => {
  assert.equal(inicioDelDiaDeChile(""), null)
  assert.equal(inicioDelDiaDeChile("20-12-2026"), null)
  assert.equal(iso(inicioDelDiaDeChile("2026-12-20T15:00")), "2026-12-20T03:00:00.000Z", "toma solo el dia")
})

test("el dia de un instante y sumar dias", async () => {
  const { diaDeChile, sumarDias } = await import("./diaDeChile.js")
  assert.equal(diaDeChile(new Date("2026-12-21T02:30:00Z")), "2026-12-20", "las 23:30 del 20 en Chile")
  assert.equal(diaDeChile(new Date("2026-12-21T03:00:00Z")), "2026-12-21")
  assert.equal(sumarDias("2026-12-31", 1), "2027-01-01")
  assert.equal(sumarDias("2026-03-01", -1), "2026-02-28")
})
