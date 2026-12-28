/*
 * EL GLOBO DE «COMPOSICION DEL COSTO» (tanda 9, 28-12-2026, pendiente
 * «maintenance-analysis-0»): era el <title> nativo del SVG, que tarda y no se
 * parece al de «Costo mensual». Ahora es un globo propio: aparece al pasar el
 * cursor por cada parte del anillo y al enfocarla con el teclado, dice esa
 * parte (nombre, % y monto) y queda dentro de la pantalla. En cinco tamaños.
 *
 *     SPEC=mantenciones_costos_globo.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { instalarApiDeMantenciones } from "./datosMantenciones.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
const nav = await firefox.launch()
const fallas = []
for (const [nombre, w, h, dpr] of ANCHOS) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, locale: "es-CL" })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  await instalarApiDeMantenciones(ctx, BASE)
  const go = () => p.goto(`${BASE}/app/company-001/mantenciones`, { waitUntil: "networkidle" })
  await go().catch(go)
  await p.locator(".maintenance-navigation-bar").waitFor({ timeout: 20000 })
  await p.locator(".maintenance-navigation-bar button", { hasText: /nalisis/ }).first().click()
  await p.waitForTimeout(1200)
  const segmentos = p.locator('[data-prueba="segmento-costo"]')
  await segmentos.first().scrollIntoViewIfNeeded()
  const n = await segmentos.count()
  const globo = p.locator('[data-prueba="globo-costo"]')
  if (await p.locator(".cost-donut-segments title").count()) fallas.push(`${nombre}: queda el <title> nativo`)
  const vistos = []
  for (let i = 0; i < n; i += 1) {
    const etiqueta = await segmentos.nth(i).getAttribute("aria-label")
    // El punto del anillo que pinta ESTE segmento: el medio de su arco.
    const punto = await segmentos.nth(i).evaluate((c) => {
      const svg = c.ownerSVGElement.getBoundingClientRect()
      const len = Number(c.getAttribute("stroke-dasharray").split(" ")[0])
      const off = -Number(c.getAttribute("stroke-dashoffset"))
      const frac = (off + len / 2) / (Math.PI * 80)
      const a = frac * 2 * Math.PI - Math.PI / 2
      const r = (svg.width / 100) * 40
      return { x: svg.left + svg.width / 2 + r * Math.cos(a), y: svg.top + svg.height / 2 + r * Math.sin(a) }
    })
    await p.mouse.move(punto.x, punto.y)
    await p.waitForTimeout(250)
    const texto = (await globo.count()) ? (await globo.innerText()).trim() : ""
    const caja = (await globo.count()) ? await globo.boundingBox() : null
    const dentro = caja && caja.x >= 0 && caja.x + caja.width <= w + 1 && caja.y >= 0
    vistos.push(texto)
    if (texto !== etiqueta || !dentro) fallas.push(`${nombre}: cursor sobre «${etiqueta}» y el globo dice «${texto}» ${dentro ? "" : "(fuera de la pantalla)"}`)
  }
  await p.mouse.move(2, h - 2)
  await p.waitForTimeout(200)
  if (await globo.count()) fallas.push(`${nombre}: el globo no se va al salir`)
  await segmentos.first().focus()
  await p.waitForTimeout(200)
  const conTeclado = (await globo.count()) ? (await globo.innerText()).trim() : ""
  if (conTeclado !== (await segmentos.first().getAttribute("aria-label"))) fallas.push(`${nombre}: con el teclado el globo dice «${conTeclado}»`)
  await p.screenshot({ path: `/salida/globo-${nombre}.png` })
  console.log(`  ${nombre.padEnd(9)} ${n} partes: ${vistos.join(" | ")} · con el teclado «${conTeclado}»`)
  if (n < 2) fallas.push(`${nombre}: el anillo tiene ${n} partes`)
  if (errores.length) fallas.push(`${nombre}: ${errores.join(" | ")}`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK mantenciones_costos_globo")
