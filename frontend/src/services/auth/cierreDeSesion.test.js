import assert from "node:assert/strict"
import { test } from "node:test"

import { borrarDatosDeSesion, esDatoDeSesion } from "./cierreDeSesion.js"

const almacen = (claves) => {
  const datos = Object.fromEntries(claves.map((k) => [k, "x"]))
  return new Proxy(datos, {
    get: (o, k) => (k === "removeItem" ? (c) => delete o[c] : o[k]),
  })
}

test("se borran los datos de la sesión y quedan las preferencias de pantalla", () => {
  const a = almacen(["sinergy-last-company-id", "sinergy-active-workspace-v1", "sinergy-reverse-geocoding-cache-v1",
    "activos.planned-routes.v1", "sinergy-driver-license-alerts:company-001:7",
    "sinergy-fleet-layout::7", "sinergy-sidebar-compact::7", "sinergy-recarga-por-version", "pendientes-cola"])
  let limpiada = false
  borrarDatosDeSesion(a, { clear: () => { limpiada = true } })
  assert.deepEqual(Object.keys(a).sort(), ["pendientes-cola", "sinergy-fleet-layout::7", "sinergy-recarga-por-version", "sinergy-sidebar-compact::7"])
  assert.ok(limpiada, "sessionStorage se limpia entero")
})

test("qué es dato de sesión", () => {
  assert.ok(esDatoDeSesion("sinergy-last-company-id"))
  assert.ok(!esDatoDeSesion("sinergy-fleet-layout::3"))
  assert.ok(!esDatoDeSesion("sinergy.bandeja.porPagina::3"))
})
