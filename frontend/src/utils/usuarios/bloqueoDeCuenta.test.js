import assert from "node:assert/strict"
import { test } from "node:test"

import { minutosRestantes, textoDeBloqueo } from "./bloqueoDeCuenta.js"

test("los minutos que faltan descuentan lo que pasó desde que llegaron", () => {
  assert.equal(minutosRestantes(900, 0, 0), 15)
  assert.equal(minutosRestantes(900, 0, 60_000), 14)
  assert.equal(minutosRestantes(61, 0, 0), 2, "se redondea hacia arriba: 61 s son 2 minutos")
  assert.equal(minutosRestantes(30, 0, 0), 1, "menos de un minuto dice 1, no 0")
})

test("vencido o sin dato, no hay bloqueo (el botón no se muestra)", () => {
  assert.equal(minutosRestantes(60, 0, 60_000), null)
  assert.equal(minutosRestantes(60, 0, 90_000), null)
  assert.equal(minutosRestantes(undefined, 0, 0), null)
})

test("el texto dice cuánto falta y a qué hora, en singular o plural", () => {
  assert.equal(textoDeBloqueo(1), "Bloqueada por intentos fallidos. Se desbloquea sola en 1 minuto.")
  assert.equal(textoDeBloqueo(12, "14:05"), "Bloqueada por intentos fallidos. Se desbloquea sola en 12 minutos (a las 14:05).")
  assert.equal(textoDeBloqueo(null), "")
})
