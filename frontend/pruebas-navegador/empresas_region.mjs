/*
 * REGION Y COMUNA EN EMPRESAS (28-12-2026, companies-1 y -2), en cinco
 * tamaños: en «Nueva empresa» la region es un desplegable con las 16 y la
 * comuna se elige entre las de esa region (apagada hasta elegirla); en los
 * filtros, «Región y comuna» es un solo bloque en cascada. Nada se sale de la
 * pantalla.
 *
 *     SPEC=empresas_region.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { CATALOGO_ADMINISTRACION, EMPRESAS, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
const nav = await firefox.launch()
const fallas = []
for (const [nombre, w, h, dpr] of ANCHOS) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const ruta = new URL(r.request().url()).pathname
    const cuerpo = ruta === "/api/companies" ? EMPRESAS : ruta === "/api/catalog" ? CATALOGO_ADMINISTRACION : para(r.request().url(), r.request().postData())
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(cuerpo) })
  })
  const go = () => p.goto(`${BASE}/app/company-001/empresas`, { waitUntil: "networkidle" })
  await go().catch(go)
  await p.waitForTimeout(1500)
  await p.getByRole("button", { name: /Nueva empresa/ }).first().click()
  const editor = p.locator(".company-editor-dialog")
  await editor.waitFor({ timeout: 5000 })
  const region = editor.locator('[data-prueba="empresa-region"]')
  const comuna = editor.locator('[data-prueba="empresa-comuna"]')
  await region.scrollIntoViewIfNeeded()
  const apagada = await comuna.isDisabled()
  const regiones = (await region.locator("option").allInnerTexts()).slice(1)
  await region.selectOption("La Araucanía")
  const comunas = (await comuna.locator("option").allInnerTexts()).slice(1)
  await comuna.selectOption("Temuco")
  await region.selectOption("Ñuble")
  const tras = await comuna.inputValue()
  const fuera = await editor.evaluate((d) => [...d.querySelectorAll("select, input, button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1) }).length)
  const r = `regiones ${regiones.length} · Araucanía ${comunas.length} comunas · al cambiar a Ñuble la comuna queda «${tras}» · fuera ${fuera}`
  console.log(`  ${nombre.padEnd(9)} ${r}`)
  if (!apagada || regiones.length !== 16 || comunas.length !== 32 || !comunas.includes("Temuco") || tras !== "" || fuera) fallas.push(`${nombre}: ${r} · apagada al abrir ${apagada}`)
  await editor.getByRole("button", { name: /Cancelar|Cerrar/ }).first().click().catch(() => p.keyboard.press("Escape"))
  await p.waitForTimeout(400)
  if (await p.locator("[data-prueba='pregunta-descartar']").isVisible().catch(() => false)) await p.locator("[data-prueba='descartar-cambios']").click()
  await p.waitForTimeout(300)
  // El filtro: en angosto va plegado en un boton.
  const boton = p.locator(".empresas-boton-filtros").filter({ visible: true })
  if (await boton.count()) { await boton.first().click(); await p.waitForTimeout(300) }
  const bloque = p.locator('[data-prueba="filtro-region-comuna"]').filter({ visible: true }).first()
  const hay = await bloque.count()
  const comunaApagada = hay ? await bloque.locator("#company-city-filter").isDisabled() : false
  await p.screenshot({ path: `/salida/empresas-${nombre}.png` })
  if (!hay || !comunaApagada) fallas.push(`${nombre}: filtro en cascada ${hay ? "con la comuna encendida sin región" : "no está"}`)
  if (errores.length) fallas.push(`${nombre}: ${errores.join(" | ")}`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK empresas_region")
