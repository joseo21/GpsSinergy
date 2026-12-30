/*
 * DOS PENDIENTES DEL 30-12-2026, en los cinco tamaños:
 *   454738e8  Itinerarios: «Seleccionar todas» en el menu de columnas
 *   549f1416  las fechas: al TIPEAR «17122026» los guiones se ponen solos
 *
 *     SPEC=columnas_y_fechas.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const DIA = "02-10-2026"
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
  try {
    const g = () => p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" })
    await g().catch(g)
    await p.waitForTimeout(2000)
    await p.locator('[data-prueba="solapa-itinerarios"]').click(); await p.waitForTimeout(800)
    await p.getByRole("button", { name: "Fecha", exact: true }).filter({ visible: true }).first().click(); await p.waitForTimeout(300)
    // Los guiones solos: se tipea sin guiones
    const desde = p.locator('input[data-campo-fecha]').filter({ visible: true }).nth(0)
    await desde.fill("")
    await desde.pressSequentially("02102026", { delay: 20 })
    const escrito = await desde.inputValue()
    if (escrito !== DIA) falla(`tipeando 02102026 quedó «${escrito}»`)
    await p.locator('input[data-campo-fecha]').filter({ visible: true }).nth(1).fill(DIA)
    await p.locator('[data-prueba="abrir-vehiculos"]').click(); await p.waitForTimeout(400)
    await p.locator('[data-prueba="vehiculo-ABCD11"]').click(); await p.waitForTimeout(400)
    await p.locator('[data-prueba="abrir-vehiculos"]').click(); await p.waitForTimeout(300)
    await p.getByRole("button", { name: /^Buscar/ }).first().click(); await p.waitForTimeout(2500)
    // Seleccionar todas
    await p.locator('[data-prueba="boton-columnas"]').filter({ visible: true }).first().click(); await p.waitForTimeout(400)
    const panel = p.locator('[data-prueba="panel-columnas"]').filter({ visible: true }).first()
    const cuenta = async () => (await panel.innerText()).match(/(\d+) de (\d+) activas/)
    // Se saca una columna para que «Seleccionar todas» tenga algo que hacer.
    await panel.locator('input[type="checkbox"]:checked:not(:disabled)').first().uncheck(); await p.waitForTimeout(300)
    const antes = await cuenta()
    if (antes && antes[1] === antes[2]) falla(`sacar una columna no cambió la cuenta: ${antes[0]}`)
    await panel.locator('[data-prueba="columnas-todas"]').click(); await p.waitForTimeout(400)
    const despues = await cuenta()
    if (!despues || despues[1] !== despues[2]) falla(`«Seleccionar todas»: ${despues?.[0]}`)
    if (!(await panel.locator('[data-prueba="columnas-todas"]').isDisabled())) falla("con todas puestas el botón sigue activo")
    console.log(`  ${nombre.padEnd(9)} tipear 02102026 → «${escrito}» · columnas ${antes?.[0]} → ${despues?.[0]}`)
  } catch (e) {
    await p.screenshot({ path: `/salida/columnas-fechas-${nombre}.png` }).catch(() => {})
    falla(String(e.message).split("\n")[0] + " @" + (String(e.stack).match(/columnas_y_fechas.mjs:(\d+)/) || [])[1])
  }
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK columnas_y_fechas")
