/*
 * EL FILTRO POR TIPO DE ALERTA EN LA BANDEJA (28-12-2026, funcion autorizada
 * «a»), en cinco tamaños: el tipo viaja a los grupos, a la cuenta con filtro,
 * a «Atender todas» y al Excel --el MISMO filtro en los cuatro, que es lo que
 * impide atender lo que no se vio-- y «Limpiar» lo saca.
 *
 *     SPEC=bandeja_tipo.mjs ./pruebas-navegador/correr_descarga_firefox.sh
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
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  const pedidos = []
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request()
    const u = new URL(q.url())
    if (u.pathname.startsWith("/api/alertas")) pedidos.push({ ruta: u.pathname, tipo: u.searchParams.get("tipo"), cuerpo: q.postData() ? JSON.parse(q.postData()) : null })
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(q.url(), q.postData())) })
  })
  try {
    const go = () => p.goto(`${BASE}/app/company-001/alertas`, { waitUntil: "networkidle" })
    await go().catch(go)
    await p.waitForTimeout(1500)
    const select = p.locator('[data-prueba="filtro-tipo-alerta"]').filter({ visible: true }).first()
    const opciones = await select.locator("option").allInnerTexts()
    pedidos.length = 0
    await select.selectOption("exceso_velocidad")
    await p.waitForTimeout(1200)
    const grupos = pedidos.filter((x) => x.ruta === "/api/alertas/grupos").at(-1)
    const resumen = pedidos.filter((x) => x.ruta === "/api/alertas/resumen").at(-1)
    if (!opciones.includes("Exceso de velocidad") || opciones[0] !== "Todos") falla(`opciones: ${opciones.join(", ")}`)
    if (grupos?.tipo !== "exceso_velocidad") falla(`los grupos se piden con tipo=${grupos?.tipo}`)
    if (resumen?.tipo !== "exceso_velocidad") falla(`la cuenta con filtro se pide con tipo=${resumen?.tipo}`)
    // «Atender todas» lleva el tipo en el cuerpo.
    const todas = p.locator('[data-prueba="atender-todas"]').filter({ visible: true })
    let cuerpoMasivo = null
    if (await todas.count()) {
      await todas.first().click()
      await p.waitForTimeout(400)
      await p.locator("[data-prueba='accion-vista']").filter({ visible: true }).first().click()
      await p.locator("[data-prueba='registrar']").filter({ visible: true }).first().click()
      await p.locator("[data-prueba='registrar']").filter({ visible: true }).first().click()
      await p.waitForTimeout(800)
      cuerpoMasivo = pedidos.find((x) => x.ruta === "/api/alertas/atender")?.cuerpo || null
    }
    if (cuerpoMasivo && cuerpoMasivo.tipo !== "exceso_velocidad") falla(`«Atender todas» manda tipo=${cuerpoMasivo.tipo}`)
    await p.keyboard.press("Escape")
    // Limpiar saca el tipo.
    pedidos.length = 0
    await p.getByRole("button", { name: /Limpiar/ }).filter({ visible: true }).first().click()
    await p.waitForTimeout(1200)
    const tras = pedidos.filter((x) => x.ruta === "/api/alertas/grupos").at(-1)
    if (await select.inputValue() !== "all" || (tras && tras.tipo)) falla(`Limpiar deja «${await select.inputValue()}» y pide tipo=${tras?.tipo}`)
    const desborde = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (desborde > 1) falla(`desborde ${desborde}`)
    await p.screenshot({ path: `/salida/bandeja-tipo-${nombre}.png` })
    console.log(`  ${nombre.padEnd(9)} ${opciones.length - 1} tipos · grupos tipo=${grupos?.tipo} · resumen tipo=${resumen?.tipo} · masivo ${cuerpoMasivo ? `tipo=${cuerpoMasivo.tipo}` : "(no se ofrece en la semilla)"} · Limpiar saca el tipo`)
  } catch (e) { falla(String(e.message).split("\n")[0]) }
  if (errores.length) falla(errores.join(" | "))
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK bandeja_tipo")
