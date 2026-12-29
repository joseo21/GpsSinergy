import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import { MARCA, tituloDePestana } from "./tituloDePestana.js"

test("cada pantalla con su nombre delante de la marca", () => {
  assert.equal(tituloDePestana("AppAlertas"), "Alertas · GPS | SINERGYGROUP")
  assert.equal(tituloDePestana("AppActivos"), "Flota · GPS | SINERGYGROUP")
  assert.equal(tituloDePestana("AppReports"), "Informes · GPS | SINERGYGROUP")
  assert.equal(tituloDePestana("Login"), "Iniciar sesión · GPS | SINERGYGROUP")
  assert.equal(tituloDePestana("NoExiste"), MARCA)
  assert.equal(tituloDePestana(undefined), MARCA)
})

test("toda ruta con nombre del router tiene su titulo (salvo las que solo deciden a donde ir)", () => {
  const router = readFileSync(new URL("../router/index.js", import.meta.url), "utf8")
  const nombres = [...router.matchAll(/name: "([A-Za-z]+)"/g)].map((m) => m[1])
  const sinTitulo = nombres.filter((n) => tituloDePestana(n) === MARCA && !["Configuracion", "ConfiguracionSeccion", "AppConfiguracion"].includes(n))
  assert.deepEqual(sinTitulo, [])
})

test("el index.html arranca con la marca y no con «frontend»", () => {
  const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8")
  assert.match(html, /<title>GPS \| SINERGYGROUP<\/title>/)
  assert.match(html, /<html lang="es">/)
  assert.match(html, /rel="icon" type="image\/svg\+xml" href="\/favicon.svg"/)
})
