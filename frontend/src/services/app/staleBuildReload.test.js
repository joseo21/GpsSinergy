import assert from "node:assert/strict"
import test from "node:test"

import { esTrozoQueYaNoExiste } from "./staleBuildReload.js"

test("reconoce el trozo que el despliegue se llevo, en los tres navegadores", () => {
  // Los mensajes reales, copiados de la consola.
  const mensajes = [
    "TypeError: error loading dynamically imported module: https://gps.sinergychile.cl/assets/routeReportService-BiQ-1rIs.js",
    "Failed to fetch dynamically imported module: /assets/ItineraryCharts-BFndkO6t.js",
    'La carga del módulo fue bloqueada debido a un tipo MIME ("text/html") no permitido',
    "Importing a module script failed.",
    "Load failed",
  ]

  mensajes.forEach((mensaje) => {
    assert.equal(esTrozoQueYaNoExiste(mensaje), true, mensaje)
    assert.equal(esTrozoQueYaNoExiste(new Error(mensaje)), true, mensaje)
  })
})

test("no confunde un error del modulo con una version vieja", () => {
  /*
   * Recargar solo arregla el trozo que ya no existe. Ante cualquier otra
   * cosa, recargar la esconderia y ademas no la arreglaria.
   */
  const ajenos = [
    new TypeError("Cannot read properties of undefined (reading 'lat')"),
    new Error("NetworkError when attempting to fetch resource."),
    new Error("HTTP 401"),
    new Error("Sesion expirada"),
    undefined,
    null,
  ]

  ajenos.forEach((motivo) => {
    assert.equal(esTrozoQueYaNoExiste(motivo), false, String(motivo))
  })
})

test("recarga solo si la version servida es otra y no se intento ya", async () => {
  const { debeRecargar } = await import("./staleBuildReload.js")
  assert.equal(debeRecargar("a", "b", null), true, "otra version: recargar")
  assert.equal(debeRecargar("a", "a", null), false, "la misma: no")
  assert.equal(debeRecargar("a", "b", "b"), false, "ya se intento con esa: no insistir (bucle)")
  assert.equal(debeRecargar("", "b", null), false, "sin version propia (desarrollo): no")
  assert.equal(debeRecargar("a", undefined, null), false, "sin respuesta: no")
})
