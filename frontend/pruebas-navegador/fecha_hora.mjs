/*
 * EL FILTRO DE FECHA Y HORA DEL ITINERARIO COMO ICONO (30-12-2026, pendiente
 * be43e51b), en los cinco tamaños: el boton dice «Todo el período» sin filtro;
 * el panel no se corta en el borde (en el telefono es una hoja abajo); los
 * atajos son los de arriba (elegir «Ayer» en el panel marca «Ayer» arriba); el
 * calendario elige un rango; Esc y un clic afuera lo cierran; «Aplicar» con
 * horas en dos dias deja el rotulo corto y el punto; «Limpiar» vuelve a
 * 00:00–23:59 y el rotulo a «Todo el período».
 *
 *     SPEC=fecha_hora.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { DIA_ITINERARIO, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
  .filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const nav = await firefox.launch()
const fallas = []
for (const [nombre, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${nombre}: ${t}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(r.request().url(), r.request().postData())) }))
  const visible = (sel) => p.locator(sel).filter({ visible: true }).first()
  try {
    const go = () => p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" })
    await go().catch(go)
    await p.waitForTimeout(1800)
    await visible('[data-prueba="solapa-itinerarios"]').click()
    await p.waitForTimeout(600)
    await p.getByRole("button", { name: "Fecha", exact: true }).filter({ visible: true }).first().click()
    const fechas = p.locator("input[data-campo-fecha]").filter({ visible: true })
    await fechas.nth(0).fill(DIA_ITINERARIO)
    await fechas.nth(1).fill(DIA_ITINERARIO)
    await visible('[data-prueba="abrir-vehiculos"]').click()
    await visible('[data-prueba="vehiculo-ABCD11"]').click()
    await visible('[data-prueba="abrir-vehiculos"]').click()
    await p.getByRole("button", { name: /^Buscar/ }).filter({ visible: true }).first().click()
    await p.waitForTimeout(2500)

    const boton = visible('[data-prueba="boton-fecha-hora"]')
    await boton.scrollIntoViewIfNeeded()
    const rotulo = async () => (await visible('[data-prueba="boton-fecha-hora"]').innerText()).trim()
    const r0 = await rotulo()
    if (r0 !== "Todo el período") falla(`sin filtro dice «${r0}»`)
    if (await p.locator('[data-prueba="filtro-hora"]').count()) falla("quedó la fila vieja de horas")

    // Abrir: entero en la pantalla; en el telefono, hoja abajo.
    await boton.click()
    const panel = visible('[data-prueba="panel-fecha-hora"]')
    await panel.waitFor()
    const caja = await panel.boundingBox()
    const vw = w, vh = h
    if (caja.x < 0 || caja.y < 0 || caja.x + caja.width > vw + 1 || caja.y + caja.height > vh + 1) falla(`el panel se corta: ${JSON.stringify(caja)}`)
    if (nombre === "telefono" && Math.abs(caja.y + caja.height - vh) > 2) falla("en el telefono no es una hoja abajo")
    // Las fechas del panel son las del periodo.
    const desdeTxt = await panel.locator('[data-prueba="fh-desde-fecha"]').inputValue()
    if (desdeTxt !== `${DIA_ITINERARIO.slice(8)}-${DIA_ITINERARIO.slice(5, 7)}-${DIA_ITINERARIO.slice(0, 4)}`) falla(`Desde en el panel: «${desdeTxt}»`)

    // Esc cierra.
    await p.keyboard.press("Escape"); await p.waitForTimeout(300)
    if (await p.locator('[data-prueba="panel-fecha-hora"]').count()) falla("Esc no cierra")
    // Clic afuera cierra.
    await visible('[data-prueba="boton-fecha-hora"]').click()
    await p.mouse.click(5, 5); await p.waitForTimeout(300)
    if (await p.locator('[data-prueba="panel-fecha-hora"]').count()) falla("un clic afuera no cierra")

    // El calendario elige un rango: dos clics.
    await visible('[data-prueba="boton-fecha-hora"]').click()
    const pan = visible('[data-prueba="panel-fecha-hora"]')
    await pan.locator('[data-prueba="fh-dia-2026-10-01"]').click()
    await pan.locator('[data-prueba="fh-dia-2026-10-02"]').click()
    const d1 = await pan.locator('[data-prueba="fh-desde-fecha"]').inputValue()
    const d2 = await pan.locator('[data-prueba="fh-hasta-fecha"]').inputValue()
    if (d1 !== "01-10-2026" || d2 !== "02-10-2026") falla(`rango del calendario: ${d1} a ${d2}`)
    // Horas en dos dias y aplicar.
    const horas = pan.locator('[data-prueba="hora"]')
    await horas.nth(0).selectOption("08")
    await horas.nth(1).selectOption("12")
    await pan.locator('[data-prueba="minutos"]').nth(1).selectOption("00")
    await pan.locator('[data-prueba="fh-aplicar"]').click()
    await p.waitForTimeout(1500)
    const r1 = await rotulo()
    const punto = await p.locator('[data-prueba="fecha-hora-punto"]').filter({ visible: true }).count()
    if (r1 !== "01-10 08:00 – 02-10 12:00" || !punto) falla(`tras aplicar: «${r1}» (punto ${punto})`)

    // Limpiar: el periodo entero otra vez.
    await visible('[data-prueba="boton-fecha-hora"]').click()
    await visible('[data-prueba="panel-fecha-hora"] [data-prueba="fh-limpiar"]').click()
    await visible('[data-prueba="panel-fecha-hora"] [data-prueba="fh-aplicar"]').click()
    await p.waitForTimeout(1200)
    const r2 = await rotulo()
    if (r2 !== "Todo el período") falla(`tras limpiar: «${r2}»`)

    // El atajo del panel es el de arriba.
    await visible('[data-prueba="boton-fecha-hora"]').click()
    await visible('[data-prueba="panel-fecha-hora"] [data-prueba="fecha-hora-atajo-yesterday"]').click()
    await p.waitForTimeout(1500)
    const cerrado = !(await p.locator('[data-prueba="panel-fecha-hora"]').count())
    const ayerArriba = await p.getByRole("button", { name: "Ayer", exact: true }).filter({ visible: true }).first().getAttribute("class")
    if (!cerrado || !/bg-\[#102372\]/.test(ayerArriba || "")) falla(`el atajo: panel cerrado ${cerrado} · arriba «${ayerArriba}»`)
    if (errores.length) falla(`errores: ${errores.slice(0, 2).join(" | ")}`)
    console.log(`  ${nombre.padEnd(9)} «${r0}» · panel ${Math.round(caja.width)}x${Math.round(caja.height)} · rango ${d1} a ${d2} · «${r1}» · limpiar «${r2}» · atajo ok`)
  } catch (e) {
    await p.screenshot({ path: `/salida/fh-${nombre}.png` }).catch(() => {})
    falla(String(e.message).split("\n")[0])
  }
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK fecha_hora")
