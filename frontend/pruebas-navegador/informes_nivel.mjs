/*
 * BASICOS Y PROFESIONALES EN LA BIBLIOTECA (28-12-2026, pendiente reports-2):
 * cada informe profesional lleva la etiqueta «Profesional», y el filtro
 * «Todos / Básicos / Profesionales» deja ver unos u otros. En Informes y en la
 * solapa de Flota, en cinco tamaños.
 *
 *     SPEC=informes_nivel.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
const nav = await firefox.launch()
const fallas = []
const medir = (p) => p.evaluate(() => {
  const b = document.querySelector("[data-prueba='biblioteca-informes']")
  const tarjetas = [...b.querySelectorAll("article")].filter((a) => a.offsetParent)
  return tarjetas.map((a) => ({ nombre: a.querySelector("h2, p")?.innerText.trim() || "", pro: Boolean(a.querySelector("[data-prueba='chip-profesional']")) }))
})
for (const [nombre, w, h, dpr] of ANCHOS) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(r.request().url(), r.request().postData())) }))
  const go = (u) => p.goto(`${BASE}${u}`, { waitUntil: "networkidle" })
  for (const [donde, ruta] of [["Informes", "/app/company-001/informes"], ["Flota", "/app/company-001/activos"]]) {
    await go(ruta).catch(() => go(ruta))
    await p.waitForTimeout(1500)
    if (donde === "Flota") { await p.locator("main button", { hasText: "Informes" }).first().click(); await p.waitForTimeout(1000) }
    const b = p.locator("[data-prueba='biblioteca-informes']").first()
    const todos = await medir(p)
    const etiquetaBien = todos.every((t) => t.pro === /informe profesional/i.test(t.nombre))
    await b.locator("[data-prueba='nivel-pro']").click(); await p.waitForTimeout(400)
    const pro = await medir(p)
    await b.locator("[data-prueba='nivel-basic']").click(); await p.waitForTimeout(400)
    const basicos = await medir(p)
    await b.locator("[data-prueba='nivel-all']").click(); await p.waitForTimeout(300)
    const desborde = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    const r = `todos ${todos.length} (pro ${todos.filter((t) => t.pro).length}) · Profesionales ${pro.length} · Básicos ${basicos.length}`
    console.log(`  ${nombre.padEnd(9)} ${donde.padEnd(9)} ${r}`)
    if (!todos.length || !etiquetaBien) fallas.push(`${nombre} ${donde}: la etiqueta no calza con el nombre ${JSON.stringify(todos.filter((t) => t.pro !== /informe profesional/i.test(t.nombre)))}`)
    if (!pro.length || !pro.every((t) => t.pro)) fallas.push(`${nombre} ${donde}: «Profesionales» muestra ${JSON.stringify(pro)}`)
    if (!basicos.length || basicos.some((t) => t.pro)) fallas.push(`${nombre} ${donde}: «Básicos» muestra profesionales`)
    if (desborde > 1) fallas.push(`${nombre} ${donde}: desborde ${desborde}`)
    await p.screenshot({ path: `/salida/nivel-${donde}-${nombre}.png` })
  }
  if (errores.length) fallas.push(`${nombre}: ${errores.join(" | ")}`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK informes_nivel")
