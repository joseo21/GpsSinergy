/*
 * LAS COLUMNAS DE LAS TABLAS (29-12-2026, tanda 10: fleet-0, 4008d6df y
 * fleet-7), en cinco tamaños, con la API simulada:
 *
 *   ancho      arrastrar el borde de una columna cambia SOLO esa; las demas
 *              conservan su ancho y, si no entra, aparece el desplazamiento
 *   persona    el ancho se guarda en /api/me/preferences (solo al arrastrar) y
 *              vuelve al recargar
 *   columnas   clic derecho en el encabezado abre el panel «Columnas» junto al
 *              clic (Flota y Mantenciones); en el telefono, mantener presionado.
 *              Esc lo cierra
 *   reporte    «28-12-2026 14:05 · hace 5 min» con el color de la antiguedad
 *
 *     SPEC=tabla_columnas.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
  .filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const nav = await firefox.launch()
const fallas = []
for (const [nombre, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${nombre}: ${t}`)
  const movil = w < 768
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: movil })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  const preferencias = {}
  const escrituras = []
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request()
    const u = new URL(q.url())
    const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
    if (q.method() !== "GET") escrituras.push({ metodo: q.method(), ruta: u.pathname, cuerpo: q.postData() })
    if (u.pathname === "/api/me/preferences" && q.method() === "GET") return json(preferencias)
    const m = u.pathname.match(/^\/api\/me\/preferences\/(.+)$/)
    if (m && q.method() === "PUT") { preferencias[decodeURIComponent(m[1])] = JSON.parse(q.postData()).value; return json({ ok: true }) }
    // Los activos de la simulacion no traen ultimo reporte: uno de hace 5 min.
    if (u.pathname === "/api/assets" && q.method() === "GET") {
      const base = para(q.url(), q.postData())
      const hace5 = new Date(Date.now() - 5 * 60000).toISOString()
      const poner = (a) => ({ ...a, lastReport: a.lastReport || hace5, timestamp: a.timestamp || hace5 })
      return json(Array.isArray(base) ? base.map(poner) : base?.items ? { ...base, items: base.items.map(poner) } : base)
    }
    return json(para(q.url(), q.postData()))
  })
  const ir = async (ruta) => {
    const go = () => p.goto(`${BASE}/app/company-001/${ruta}`, { waitUntil: "networkidle" })
    await go().catch(go)
    await p.waitForTimeout(1800)
  }
  const anchos = () => p.evaluate(() => [...document.querySelectorAll('[data-prueba="tabla-flota"] thead th')].map((th) => Math.round(th.getBoundingClientRect().width)))
  try {
    await ir("activos")
    // ── reporte ──
    const celda = p.locator('[data-antiguedad]').first()
    const texto = (await celda.innerText()).trim()
    if (!/^\d{2}-\d{2}-\d{4} \d{2}:\d{2} · hace /.test(texto) || !["normal", "ambar", "rojo"].includes(await celda.getAttribute("data-antiguedad"))) falla(`reporte: «${texto}»`)
    // ── ancho (gesto de computador: en el telefono el borde no se arrastra) ──
    escrituras.length = 0
    let antes = [], despues = [], recargado = [], guardado = {}, entrar = 0
    if (!movil) {
    antes = await anchos()
    const asa = p.locator('[data-prueba="tabla-flota"] thead th').nth(1).locator(".cursor-col-resize")
    await asa.scrollIntoViewIfNeeded()
    const caja = await asa.boundingBox()
    await p.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2)
    await p.mouse.down()
    await p.mouse.move(caja.x + 60, caja.y + caja.height / 2, { steps: 6 })
    await p.mouse.up()
    await p.waitForTimeout(1200)
    despues = await anchos()
    // Cambia la arrastrada (2.ª) y la que se queda con el sobrante (Dirección);
    // ninguna otra (29-12-2026: la tabla llena el ancho).
    const titulos = await p.evaluate(() => [...document.querySelectorAll('[data-prueba="tabla-flota"] thead th')].map((th) => th.innerText.trim().toLowerCase()))
    const cambiaron = despues.map((a, i) => (Math.abs(a - antes[i]) > 2 && !/direcci/.test(titulos[i]) ? i : -1)).filter((i) => i >= 0)
    if (cambiaron.length !== 1 || cambiaron[0] !== 1 || despues[1] - antes[1] < 40) falla(`ancho: antes ${antes.join(",")} · después ${despues.join(",")}`)
    guardado = preferencias["flota-anchos-columnas-v2"]
    // Solo la arrastrada: las demas siguen libres para estirarse.
    if (!guardado || Object.keys(guardado).length !== 1) falla(`persona: guarda ${JSON.stringify(guardado)}`)
    // ── persona: vuelve al recargar ──
    const desde = escrituras.length
    await ir("activos")
    recargado = await anchos()
    if (Math.abs(recargado[1] - despues[1]) > 2) falla(`persona: al recargar la columna mide ${recargado[1]} y no ${despues[1]}`)
    entrar = escrituras.slice(desde).filter((x) => x.metodo === "PUT" && /flota-anchos/.test(x.ruta)).length
    }
    // ── columnas: clic derecho / mantener presionado ──
    const th = p.locator('[data-prueba="tabla-flota"] thead th').nth(0)
    const r = await th.boundingBox()
    const punto = { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }
    if (movil) {
      await th.evaluate((el, pt) => el.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", clientX: pt.x, clientY: pt.y, bubbles: true })), punto)
      await p.waitForTimeout(800)
      await th.evaluate((el, pt) => el.dispatchEvent(new PointerEvent("pointerup", { pointerType: "touch", clientX: pt.x, clientY: pt.y, bubbles: true })), punto)
    } else {
      await p.mouse.click(punto.x, punto.y, { button: "right" })
    }
    await p.waitForTimeout(400)
    const panel = p.locator('[data-prueba="panel-columnas"]').filter({ visible: true }).first()
    const pr = await panel.boundingBox().catch(() => null)
    if (!pr || Math.abs(pr.x - Math.min(punto.x, w - pr.width - 8)) > 12 || pr.x + pr.width > w + 1) falla(`columnas: el panel no abre junto al punto (${JSON.stringify(pr)} vs ${JSON.stringify(punto)})`)
    await p.screenshot({ path: `/salida/columnas-flota-${nombre}.png` })
    await p.keyboard.press("Escape"); await p.waitForTimeout(300)
    if (await p.locator('[data-prueba="panel-columnas"]').filter({ visible: true }).count()) falla("columnas: Esc no cierra el panel")
    // Mantenciones -> Flota, el mismo gesto.
    await ir("mantenciones")
    const thM = p.locator(".maintenance-table thead th").first()
    const rm = await thM.boundingBox()
    const pm = { x: Math.round(rm.x + 20), y: Math.round(rm.y + rm.height / 2) }
    if (movil) {
      await thM.evaluate((el, pt) => el.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", clientX: pt.x, clientY: pt.y, bubbles: true })), pm)
      await p.waitForTimeout(800)
    } else await p.mouse.click(pm.x, pm.y, { button: "right" })
    await p.waitForTimeout(400)
    const pmr = await p.locator('[data-prueba="panel-columnas"]').filter({ visible: true }).first().boundingBox().catch(() => null)
    if (!pmr || Math.abs(pmr.y - pm.y) > 12) falla(`mantenciones: el panel no abre junto al punto (${JSON.stringify(pmr)})`)
    await p.keyboard.press("Escape"); await p.waitForTimeout(300)
    console.log(`  ${nombre.padEnd(9)} «${texto}» · arrastrar cambia solo la columna 2 (${antes[1]} -> ${despues[1]}) y se guarda (${Object.keys(guardado || {}).length} anchos); al recargar ${recargado[1]} y ${entrar} escrituras al entrar · panel de columnas junto al punto en Flota y Mantenciones`)
    if (entrar) falla(`persona: entrar escribió ${entrar} veces`)
  } catch (e) { falla(String(e.message).split("\n")[0]) }
  if (errores.length) falla(errores.join(" | "))
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK tabla_columnas")
