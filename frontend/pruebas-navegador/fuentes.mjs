/*
 * LAS CINCO FUENTES (30-12-2026, funcion b4b7252a), en los cinco tamaños:
 * «Preferencias» en el menu de la persona ofrece Sistema, Inter, Roboto, Open
 * Sans y Lato; elegir una la aplica en toda la plataforma y la guarda en el
 * servidor (user_preferences); al volver a entrar se aplica sola. Los archivos
 * vienen del propio servidor (ningun pedido a otro dominio).
 *
 *     SPEC=fuentes.mjs ./pruebas-navegador/correr_descarga_firefox.sh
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
  const preferencias = {}
  const ajenos = []
  const fuentesPedidas = []
  p.on("request", (q) => { if (!q.url().startsWith(BASE) && /fonts\.(googleapis|gstatic)|\.woff2?($|\?)|\.ttf($|\?)/.test(q.url())) ajenos.push(q.url()); if (/\.woff2?($|\?)/.test(q.url())) fuentesPedidas.push(q.url().split("/").pop()) })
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
  const ir = async () => { const g = () => p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" }); await g().catch(g); await p.waitForTimeout(1500) }
  const familia = () => p.evaluate(() => getComputedStyle(document.body).fontFamily)
  try {
    await ir()
    const antes = await familia()
    if (!/^"?Segoe UI/.test(antes)) falla(`por defecto: ${antes}`)
    await p.getByRole("button", { name: "Abrir menú de usuario" }).filter({ visible: true }).first().click(); await p.waitForTimeout(300)
    await p.locator('[data-prueba="abrir-preferencias"]').click(); await p.waitForTimeout(800)
    const opciones = await p.locator('[data-prueba^="fuente-"]').count()
    if (opciones !== 5) falla(`ofrece ${opciones} fuentes`)
    const modal = await p.locator('[data-prueba="preferencias"] section').boundingBox()
    if (modal.x < 0 || modal.x + modal.width > w + 0.5) falla("Preferencias no entra en la pantalla")
    await p.locator('[data-prueba="fuente-lato"]').click(); await p.waitForTimeout(1500)
    const ahora = await familia()
    if (!/^"?Lato/.test(ahora)) falla(`elegida Lato, la página usa ${ahora}`)
    if (preferencias.fuente !== "lato") falla(`guardó ${JSON.stringify(preferencias)}`)
    const usaLato = await p.evaluate(() => document.fonts.check('16px "Lato"'))
    await p.keyboard.press("Escape"); await p.waitForTimeout(300)
    // Al volver a entrar se aplica sola
    await ir()
    const recargada = await familia()
    if (!/^"?Lato/.test(recargada)) falla(`al volver a entrar: ${recargada}`)
    // Un campo de texto hereda
    const campo = await p.evaluate(() => { const i = document.querySelector("input"); return i ? getComputedStyle(i).fontFamily : "" })
    if (campo && !/^"?Lato/.test(campo)) falla(`un campo usa ${campo}`)
    if (ajenos.length) falla(`pedidos a otro dominio: ${ajenos.slice(0, 2).join(", ")}`)
    console.log(`  ${nombre.padEnd(9)} 5 fuentes · Lato aplicada, guardada y al volver (${usaLato ? "cargada" : "sin cargar"}) · archivos del servidor: ${[...new Set(fuentesPedidas)].length}`)
  } catch (e) {
    await p.screenshot({ path: `/salida/fuentes-falla-${nombre}.png` }).catch(() => {})
    falla(String(e.message).split("\n")[0])
  }
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK fuentes")
