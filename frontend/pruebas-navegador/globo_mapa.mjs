/*
 * EL GLOBO DEL VEHICULO SE CIERRA (30-12-2026, pendiente 24e25951), en los cinco
 * tamaños: elegido un vehiculo se ve su globo; un clic en el fondo del mapa lo
 * cierra; elegir otro lo abre (uno solo a la vez); Esc lo cierra.
 *
 *     SPEC=globo_mapa.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
const nav = await firefox.launch()
const fallas = []
for (const [nombre, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${nombre}: ${t}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(r.request().url(), r.request().postData())) }))
  const globos = () => p.locator(".leaflet-tooltip.sinergy-tooltip").filter({ visible: true }).count()
  try {
    const g = () => p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" })
    await g().catch(g)
    await p.waitForTimeout(2500)
    const filas = p.locator("tbody tr[data-activo-id]")
    await filas.nth(0).click(); await p.waitForTimeout(1200)
    const mapa = await p.locator(".leaflet-container").first().boundingBox()
    await p.mouse.move(mapa.x + 5, mapa.y + mapa.height - 5)
    const alElegir = await globos()
    if (alElegir !== 1) falla(`al elegir: ${alElegir} globos`)
    // Un clic en el FONDO del mapa: un punto donde lo que hay es el mapa mismo.
    await p.locator(".leaflet-container").first().scrollIntoViewIfNeeded()
    await p.waitForTimeout(300)
    const punto = await p.evaluate(() => {
      const r = document.querySelector(".leaflet-container").getBoundingClientRect()
      for (const fy of [0.5, 0.35, 0.65, 0.25, 0.75]) for (const fx of [0.5, 0.65, 0.35, 0.8, 0.2]) {
        const x = r.left + r.width * fx, y = r.top + r.height * fy
        const el = document.elementFromPoint(x, y)
        if (el && (el.classList.contains("leaflet-tile") || el.classList.contains("leaflet-container") || el.closest(".leaflet-tile-pane"))) return { x, y }
      }
      return null
    })
    if (!punto) throw new Error("no hay un punto libre del mapa")
    await p.mouse.click(punto.x, punto.y); await p.waitForTimeout(800)
    await p.mouse.move(punto.x, punto.y + 1)
    const trasClic = await globos()
    if (trasClic !== 0) falla(`tras el clic en el mapa: ${trasClic} globos`)
    await filas.nth(1).click(); await p.waitForTimeout(1200)
    await p.mouse.move(punto.x, punto.y + 2)
    const otro = await globos()
    if (otro !== 1) falla(`al elegir otro: ${otro} globos`)
    await p.keyboard.press("Escape"); await p.waitForTimeout(800)
    const trasEsc = await globos()
    if (trasEsc !== 0) falla(`tras Esc: ${trasEsc} globos`)
    console.log(`  ${nombre.padEnd(9)} elegir ${alElegir} · clic en el mapa ${trasClic} · otro ${otro} · Esc ${trasEsc}`)
  } catch (e) {
    await p.screenshot({ path: `/salida/globo-${nombre}.png` }).catch(() => {})
    falla(String(e.message).split("\n")[0])
  }
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK globo_mapa")
