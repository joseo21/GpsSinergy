import { strict as assert } from "node:assert"
import { test } from "node:test"

import { HORAS, minutosOfrecidos, partesDeHora, unirHora } from "./horaDe24.js"

test("la hora va siempre en 24 h y sin AM/PM", () => {
  assert.deepEqual(partesDeHora("20:00"), { hora: "20", minuto: "00" })
  assert.deepEqual(partesDeHora("8:5"), { hora: "08", minuto: "05" })
  assert.deepEqual(partesDeHora("08:00:00"), { hora: "08", minuto: "00" })
  assert.deepEqual(partesDeHora("25:00"), { hora: "08", minuto: "00" })
  assert.deepEqual(partesDeHora(""), { hora: "08", minuto: "00" })
  assert.equal(unirHora("20", "30"), "20:30")
  assert.equal(HORAS.length, 24)
  assert.equal(HORAS[0], "00")
  assert.equal(HORAS[23], "23")
  assert.ok(HORAS.every((h) => !/AM|PM/i.test(h)))
})

test("los minutos de 5 en 5, y el guardado aunque no caiga en la grilla", () => {
  assert.equal(minutosOfrecidos("00").length, 12)
  assert.ok(minutosOfrecidos("07").includes("07"))
  assert.deepEqual(minutosOfrecidos("07").slice(0, 3), ["00", "05", "07"])
})
