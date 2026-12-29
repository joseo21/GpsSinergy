/*
 * EL TITULO Y EL ICONO DE LA PESTAÑA (29-12-2026): «Pantalla · GPS |
 * SINERGYGROUP» al entrar y al navegar sin recargar, y el ícono SVG servido.
 *
 *     SPEC=pestana.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
await ctx.route("**/api/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(r.request().url(), r.request().postData())) }))
const casos = [["activos", "Flota"], ["alertas", "Alertas"], ["informes", "Informes"], ["mantenciones", "Mantenciones"], ["configuracion/alertas", "Reglas de alerta"]]
for (const [ruta, nombre] of casos) {
  const go = () => p.goto(`${BASE}/app/company-001/${ruta}`, { waitUntil: "networkidle" })
  await go().catch(go)
  await p.waitForTimeout(800)
  assert.equal(await p.title(), `${nombre} · GPS | SINERGYGROUP`, ruta)
  console.log(`  /${ruta}: «${await p.title()}»`)
}
// Navegando por el menu, sin recargar.
await p.evaluate(() => { window.history.pushState({}, "", "/app/company-001/activos"); window.dispatchEvent(new PopStateEvent("popstate")) })
await p.waitForTimeout(800)
assert.equal(await p.title(), "Flota · GPS | SINERGYGROUP", "sin recargar")
const icono = await p.evaluate(async () => {
  const href = document.querySelector('link[rel="icon"]').getAttribute("href")
  const r = await fetch(href)
  return { href, estado: r.status, tipo: r.headers.get("content-type"), svg: (await r.text()).includes("sinergy-ring") }
})
assert.deepEqual([icono.href, icono.estado, icono.svg], ["/favicon.svg", 200, true], JSON.stringify(icono))
console.log(`  ícono: ${icono.href} ${icono.estado} ${icono.tipo}`)
await nav.close()
console.log("OK pestana")
