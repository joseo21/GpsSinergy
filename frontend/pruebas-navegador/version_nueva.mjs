/*
 * UNA PESTAÑA ABIERTA DURANTE UN DESPLIEGUE (17-11-2026).
 *
 * El usuario tenia la plataforma abierta desde antes de que Sin reporte
 * cambiara de pantalla y, entrando por el MENU, seguia viendo la vieja: la
 * navegacion es del lado del navegador y el trozo viejo estaba en su
 * cache. Ahora, al navegar, la app compara su compilacion con
 * `/version.json` y, si cambio, hace la navegacion como carga completa.
 *
 *   misma version    el menu navega sin recargar
 *   version nueva    el menu recarga la pagina y llega a la pantalla pedida
 *   y no insiste     si despues de recargar sigue "otra", no hay bucle
 *
 *     SPEC=version_nueva.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { SIN_REPORTE, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
let versionServida = null // null = la del dist, tal cual
let pedidasVersion = 0
await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
await ctx.route("**/version.json", (r) => {
  pedidasVersion += 1
  return versionServida
    ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ build: versionServida }) })
    : r.continue()
})
await ctx.route("**/api/**", (r) => {
  const url = r.request().url()
  const body = /\/api\/offline/.test(url) ? SIN_REPORTE(url) : para(url, r.request().postData())
  return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) })
})
// El reloj del navegador se adelanta para saltar la espera de 60 s entre
// consultas de la version.
const adelantar = () =>
  p.evaluate(() => {
    if (!window.__ahoraReal) {
      window.__ahoraReal = Date.now
      window.__corrimiento = 0
      Date.now = () => window.__ahoraReal() + window.__corrimiento
    }
    window.__corrimiento += 120000
  })

await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" })
await p.evaluate(() => { window.__sinRecargar = true })

// 1. misma version: navega sin recargar
await adelantar()
await p.locator("[data-prueba='riel-sin-reporte']").first().click()
await p.waitForURL(/\/offline/)
await p.locator(".equipment-table-body article").first().waitFor({ timeout: 15000 })
assert.equal(await p.evaluate(() => window.__sinRecargar), true, "con la misma version el menu no recarga")
console.log(`  misma version: navega sin recargar (version consultada ${pedidasVersion} vez/veces)`)

// 2. version nueva: el menu recarga y llega a la pantalla pedida
versionServida = "otra-compilacion"
await adelantar()
const recarga = p.waitForEvent("load", { timeout: 15000 })
await p.locator("[data-prueba='riel-flota']").first().click()
await recarga
await p.waitForURL(/\/activos/)
assert.notEqual(await p.evaluate(() => window.__sinRecargar), true, "con version nueva la navegacion es una carga completa")
console.log("  version nueva: el menu hizo una carga completa y llego a Flota")

// 3. sigue "otra" despues de recargar: no insiste
await p.evaluate(() => { window.__sinRecargar = true })
await adelantar()
await p.locator("[data-prueba='riel-sin-reporte']").first().click()
await p.waitForURL(/\/offline/)
await p.waitForTimeout(800)
assert.equal(await p.evaluate(() => window.__sinRecargar), true, "no recarga dos veces por la misma version")
console.log("  no insiste con la misma version: sin bucle")
await nav.close()
console.log("OK version_nueva")
