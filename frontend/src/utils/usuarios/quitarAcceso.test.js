import test from "node:test"
import assert from "node:assert/strict"

import { consecuenciasDeQuitar, MOTIVO_ULTIMO_ACCESO } from "./quitarAcceso.js"

test("sin nada colgando, solo dice que deja de ver la empresa", () => {
  assert.deepEqual(consecuenciasDeQuitar("Robin", { reglas: 0, programaciones: 0, avisosPorCorreo: 0 }), [
    "Deja de ver la flota, los informes y las alertas de «Robin» desde ese momento.",
  ])
})

test("lo que creó sigue y los avisos se cortan, en singular y en plural", () => {
  const una = consecuenciasDeQuitar("Robin", { reglas: 1, programaciones: 1, avisosPorCorreo: 1 })
  assert.deepEqual(una.slice(1), [
    "Creó 1 regla de alerta en esa empresa: sigue funcionando.",
    "Programó 1 informe: se sigue generando.",
    "Deja de recibir 1 aviso por correo de esa empresa.",
  ])
  const varias = consecuenciasDeQuitar("Robin", { reglas: 3, programaciones: 2, avisosPorCorreo: 4 })
  assert.deepEqual(varias.slice(1), [
    "Creó 3 reglas de alerta en esa empresa: siguen funcionando.",
    "Programó 2 informes: se siguen generando.",
    "Deja de recibir 4 avisos por correo de esa empresa.",
  ])
})

test("el motivo del último acceso es el de la API", () => {
  assert.equal(MOTIVO_ULTIMO_ACCESO, "Es su único acceso: en vez de quitarlo, suspende al usuario.")
})
