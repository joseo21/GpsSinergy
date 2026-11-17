import assert from "node:assert/strict"
import test from "node:test"

import {
  estadoDeDestinatario,
  fraseDeExcluidos,
  motivoParaNoGuardarCorreo,
  rotuloDeCorreo,
} from "./correoTextos.js"

test("apagado siempre se puede guardar", () => {
  assert.equal(motivoParaNoGuardarCorreo({ objeto: "regla", activa: false }), "")
})

test("una regla con correo necesita modo, hora si es resumen, y destinatarios", () => {
  const base = { objeto: "regla", activa: true, destinatarios: [11] }
  assert.match(motivoParaNoGuardarCorreo({ ...base, modo: "" }), /inmediato o un resumen/)
  assert.match(motivoParaNoGuardarCorreo({ ...base, modo: "resumen", hora: "" }), /hora/)
  assert.match(motivoParaNoGuardarCorreo({ ...base, modo: "resumen", hora: "25:00" }), /hora/)
  assert.equal(motivoParaNoGuardarCorreo({ ...base, modo: "resumen", hora: "08:00" }), "")
  assert.equal(motivoParaNoGuardarCorreo({ ...base, modo: "inmediato" }), "")
  assert.match(
    motivoParaNoGuardarCorreo({ ...base, modo: "inmediato", destinatarios: [] }),
    /al menos un destinatario/,
  )
})

test("una programación no pide modo ni hora, sí destinatarios", () => {
  assert.equal(
    motivoParaNoGuardarCorreo({ objeto: "programacion", activa: true, destinatarios: [1] }),
    "",
  )
  assert.match(
    motivoParaNoGuardarCorreo({ objeto: "programacion", activa: true, destinatarios: [] }),
    /destinatario/,
  )
})

test("el chip de la lista dice el modo y cuántos, en singular y plural", () => {
  assert.equal(rotuloDeCorreo(null), "")
  assert.equal(rotuloDeCorreo({ modo: "inmediato", destinatarios: 1 }), "Correo inmediato · 1 destinatario")
  assert.equal(
    rotuloDeCorreo({ modo: "resumen", hora: "08:00", destinatarios: 3 }),
    "Resumen 08:00 · 3 destinatarios",
  )
  assert.equal(rotuloDeCorreo({ modo: "informe", destinatarios: 2 }), "Por correo · 2 destinatarios")
})

test("quién queda fuera se dice con su motivo", () => {
  assert.equal(fraseDeExcluidos([]), "")
  assert.equal(
    fraseDeExcluidos([{ nombre: "Beto", motivo: "ve 1 de los 2 vehículos del informe" }]),
    "Se guardó, pero Beto (ve 1 de los 2 vehículos del informe) queda fuera del correo.",
  )
  assert.match(
    fraseDeExcluidos([
      { nombre: "A", motivo: "x" },
      { nombre: "B", motivo: "y" },
    ]),
    /quedan fuera del correo: A \(x\); B \(y\)\./,
  )
})

test("un estado que el servidor agregue mañana no rompe el chip", () => {
  assert.equal(estadoDeDestinatario("otro").tono, "neutro")
  assert.equal(estadoDeDestinatario("suprimido").tono, "error")
})
