/*
 * LAS ALERTAS Y LAS ETIQUETAS EN EL MAPA, A ELECCION DE CADA PERSONA (30-12-2026,
 * funciones 0c91ea38 / f8d7fb43 y 23cb9fbb), en los cinco tamaños: encendidas por
 * defecto; las etiquetas no se enciman, crecen con «Grande», se apagan desde
 * Herramientas -> Etiquetas, se guardan en la cuenta y con poco zoom solo queda
 * la del vehiculo elegido.
 *
 *     SPEC=mapa_controles.mjs ./pruebas-navegador/correr_descarga_firefox.sh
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
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  const preferencias = {}
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request(); const u = new URL(q.url())
    const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
    if (u.pathname === "/api/me/preferences" && q.method() === "GET") return json(preferencias)
    if (u.pathname.startsWith("/api/me/preferences/") && q.method() === "PUT") {
      const clave = decodeURIComponent(u.pathname.split("/").pop()); preferencias[clave] = JSON.parse(q.postData()).value
      return json({ key: clave, value: preferencias[clave] })
    }
    return json(para(q.url(), q.postData()))
  })
  const ir = async () => { const g = () => p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" }); await g().catch(g); await p.waitForTimeout(2500) }
  const cuenta = () => p.evaluate(() => {
    const et = [...document.querySelectorAll('[data-prueba="etiqueta-vehiculo"]')].map((e) => e.getBoundingClientRect())
    let encimadas = 0
    for (let a = 0; a < et.length; a += 1) for (let b = a + 1; b < et.length; b += 1) {
      const A = et[a], B = et[b]
      if (A.left < B.right - 1 && B.left < A.right - 1 && A.top < B.bottom - 1 && B.top < A.bottom - 1) encimadas += 1
    }
    return {
      marcas: document.querySelectorAll('[data-prueba="marca-alerta-vehiculo"]').length,
      etiquetas: et.length,
      encimadas,
      patentesEnIcono: document.querySelectorAll(".sinergy-vehicle-marker__plate").length,
      elegida: document.querySelectorAll('[data-prueba="etiqueta-vehiculo"][data-elegida]').length,
      zoom: Number(document.querySelector(".leaflet-container")?.__zoom ?? -1),
    }
  })
  try {
    await ir()
    // Elegir un vehiculo acerca el mapa (zoom 15): ahi se ven las etiquetas.
    await p.locator("tbody tr[data-activo-id]").first().click(); await p.waitForTimeout(1500)
    await p.locator(".leaflet-container").first().scrollIntoViewIfNeeded()
    const antes = await cuenta()
    if (!antes.marcas || !antes.etiquetas || antes.elegida !== 1) falla(`por defecto: ${JSON.stringify(antes)} (esperaba marcas y la etiqueta del elegido)`)
    if (antes.encimadas) falla(`${antes.encimadas} etiquetas encimadas`)
    await p.screenshot({ path: `/salida/etiquetas-${nombre}.png` })
    if (antes.patentesEnIcono) falla("quedó la patente dentro del ícono")
    const abrirHerramientas = async () => { await p.locator('[data-prueba="herramientas-mapa"]').filter({ visible: true }).first().click(); await p.waitForTimeout(300) }
    await abrirHerramientas()
    // Tamaño grande: la letra crece.
    await p.locator('[data-prueba="mapa-etiquetas-boton"]').filter({ visible: true }).first().click()
    const panelEt = p.locator('[data-prueba="mapa-etiquetas-panel"]').filter({ visible: true }).first()
    const px = () => p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('[data-prueba="etiqueta-vehiculo"]') || document.body).fontSize))
    const pxAntes = await px()
    await panelEt.locator('[data-prueba="etiquetas-tamano-grande"]').click(); await p.waitForTimeout(500)
    const pxDespues = await px()
    if (!(pxDespues > pxAntes)) falla(`el tamaño no cambia: ${pxAntes} → ${pxDespues}`)
    await panelEt.locator('[data-prueba="etiquetas-mostrar"]').uncheck(); await p.waitForTimeout(500)
    await p.keyboard.press("Escape")
    const bAlertas = p.locator('[data-prueba="mapa-alternar-alertas"]').filter({ visible: true }).first()
    await bAlertas.click(); await p.waitForTimeout(800)
    const apagado = await cuenta()
    if (apagado.marcas || apagado.etiquetas) falla(`apagados: ${JSON.stringify(apagado)}`)
    const et = preferencias["mapa-etiquetas"]
    if (preferencias["mapa-alertas"] !== false || !et || et.mostrar !== false || et.tamano !== "grande") falla(`guardó ${JSON.stringify(preferencias)}`)
    await ir()
    const vuelta = await cuenta()
    if (vuelta.marcas || vuelta.etiquetas) falla(`al volver a entrar: ${JSON.stringify(vuelta)}`)
    await abrirHerramientas()
    await p.locator('[data-prueba="mapa-alternar-alertas"]').filter({ visible: true }).first().click(); await p.waitForTimeout(800)
    await p.locator('[data-prueba="mapa-etiquetas-boton"]').filter({ visible: true }).first().click()
    await p.locator('[data-prueba="mapa-etiquetas-panel"] [data-prueba="etiquetas-mostrar"]').filter({ visible: true }).first().check(); await p.waitForTimeout(500)
    await p.keyboard.press("Escape")
    // Con poco zoom (vista de pais) solo queda la del elegido.
    await p.locator("tbody tr[data-activo-id]").first().click(); await p.waitForTimeout(1500)
    const menos = p.locator(".leaflet-control-zoom-out").filter({ visible: true }).first()
    await p.locator(".leaflet-container").first().scrollIntoViewIfNeeded()
    for (let i = 0; i < 12; i += 1) { if (await menos.evaluate((b) => b.classList.contains("leaflet-disabled"))) break; await menos.click(); await p.waitForTimeout(250) }
    await p.waitForTimeout(900)
    const lejos = await cuenta()
    if (!lejos.marcas) falla("encender alertas no las vuelve a mostrar")
    if (lejos.elegida !== 1 || lejos.etiquetas !== 1) falla(`con poco zoom: ${JSON.stringify(lejos)} (esperaba solo la del elegido)`)
    console.log(`  ${nombre.padEnd(9)} ${antes.etiquetas} etiquetas sin encimar · ${pxAntes}→${pxDespues} px · apagadas ${apagado.etiquetas} · al volver ${vuelta.etiquetas} · lejos ${lejos.etiquetas} (elegida ${lejos.elegida})`)
  } catch (e) {
    await p.screenshot({ path: `/salida/mapa-controles-${nombre}.png` }).catch(() => {})
    falla(String(e.message).split("\n")[0])
  }
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK mapa_controles")
