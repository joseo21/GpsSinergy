import assert from "node:assert/strict"
import test from "node:test"

import {
  getMaxSpeedFooter,
  getMaxSpeedInfo,
  tieneFixValido,
} from "./assetReportRenderModelUtils.js"

const fila = (speed, extra = {}) => ({
  speed,
  timeLabel: "10:00",
  dateLabel: "28-09-2026",
  address: "Calle A",
  gpsFix: "Fix 3D",
  ...extra,
})

test("devuelve la maxima, no el promedio", () => {
  const info = getMaxSpeedInfo([fila("45"), fila("88"), fila("62")])

  assert.equal(info.speed, 88)
  assert.equal(info.label, "88 km/h")
})

test("los puntos SIN FIX no cuentan", () => {
  // La regresion que esto cuida: una lectura mala da un pico que no existio,
  // y el resumen lo mostraria como el numero mas grande de la pantalla.
  const info = getMaxSpeedInfo([
    fila("45"),
    fila("180", { gpsFix: "Sin fix" }),
    fila("88", { gpsFix: "3D" }),
  ])

  assert.equal(info.speed, 88, "tomo el pico sin fix")
})

test("reconoce las formas de 'sin fix' que usa la plataforma", () => {
  for (const malo of ["Sin fix", "sin fix", "SIN FIX", "Sin señal", "no fix", "invalid", "0", false]) {
    assert.equal(tieneFixValido({ gpsFix: malo }), false, `${String(malo)} deberia ser invalido`)
  }
  for (const bueno of ["Fix 3D", "3D", "2D", "ok"]) {
    assert.equal(tieneFixValido({ gpsFix: bueno }), true, `${bueno} deberia ser valido`)
  }
})

test("un fix desconocido o ausente NO descarta el punto", () => {
  // Tirar puntos que no sabemos juzgar dejaria el resumen vacio en vez de
  // impreciso, y eso es peor. Ademas hay filas viejas sin el campo.
  assert.equal(tieneFixValido({}), true)
  assert.equal(tieneFixValido({ gpsFix: null }), true)
  assert.equal(tieneFixValido({ gpsFix: "" }), true)
  assert.equal(getMaxSpeedInfo([fila("70", { gpsFix: undefined })]).speed, 70)
})

test("trae cuando y donde ocurrio", () => {
  const info = getMaxSpeedInfo([
    fila("45", { timeLabel: "09:00", address: "Calle A" }),
    fila("88", { timeLabel: "12:30", address: "Ruta 5 Sur, Rengo" }),
  ])

  assert.equal(info.timeLabel, "12:30")
  assert.equal(info.address, "Ruta 5 Sur, Rengo")
  assert.equal(getMaxSpeedFooter(info), "12:30 · Ruta 5 Sur, Rengo")
})

test("sin direccion queda solo la hora, sin separador suelto", () => {
  const info = getMaxSpeedInfo([fila("88", { timeLabel: "12:30", address: "Sin direccion" })])

  assert.equal(info.address, "")
  assert.equal(getMaxSpeedFooter(info), "12:30")
})

test("sin datos no inventa un cero", () => {
  // Es la misma regla del resto de la plataforma: lo que no existe se
  // muestra como tal, no como 0 km/h a las 00:00.
  assert.equal(getMaxSpeedInfo([]), null)
  assert.equal(getMaxSpeedInfo([fila("0"), fila(null), fila("")]), null)
  assert.equal(getMaxSpeedFooter(null), "sin datos de velocidad")
})

test("las velocidades en texto con coma decimal se leen igual", () => {
  const info = getMaxSpeedInfo([fila("45,5"), fila("88,2")])

  assert.ok(info.speed > 88 && info.speed < 89, `leyo ${info.speed}`)
})

test("con empate se queda con el primero y no pierde la fila", () => {
  const info = getMaxSpeedInfo([
    fila("88", { timeLabel: "09:00" }),
    fila("88", { timeLabel: "18:00" }),
  ])

  assert.equal(info.timeLabel, "09:00")
  assert.ok(info.row)
})
