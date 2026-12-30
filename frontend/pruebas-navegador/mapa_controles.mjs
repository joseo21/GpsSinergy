/*
 * LAS ALERTAS Y LAS PATENTES EN EL MAPA, A ELECCION DE CADA PERSONA (30-12-2026,
 * funciones 0c91ea38 / f8d7fb43 y 1d684524), en los cinco tamaños: dos botones
 * en la columna de herramientas, encendidos por defecto; apagar «Alertas» saca
 * las marcas de los vehiculos y apagar «Patentes» saca la etiqueta; cada cambio
 * se guarda en la cuenta y al volver a entrar se respeta.
 *
 *     SPEC=mapa_controles.mjs ./pruebas-navegador/correr_descarga_firefox.sh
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
  const cuenta = () => p.evaluate(() => ({
    marcas: document.querySelectorAll('[data-prueba="marca-alerta-vehiculo"]').length,
    patentes: document.querySelectorAll(".sinergy-vehicle-marker__plate").length,
  }))
  try {
    await ir()
    const antes = await cuenta()
    if (!antes.marcas || !antes.patentes) falla(`por defecto: ${JSON.stringify(antes)} (esperaba marcas y patentes)`)
    const abrirHerramientas = async () => { await p.locator('[data-prueba="herramientas-mapa"]').filter({ visible: true }).first().click(); await p.waitForTimeout(300) }
    await abrirHerramientas()
    const bAlertas = p.locator('[data-prueba="mapa-alternar-alertas"]').filter({ visible: true }).first()
    const bPatentes = p.locator('[data-prueba="mapa-alternar-patentes"]').filter({ visible: true }).first()
    await bAlertas.click(); await p.waitForTimeout(800)
    await bPatentes.click(); await p.waitForTimeout(800)
    const apagado = await cuenta()
    if (apagado.marcas || apagado.patentes) falla(`apagados: ${JSON.stringify(apagado)}`)
    if (preferencias["mapa-alertas"] !== false || preferencias["mapa-patentes"] !== false) falla(`guardó ${JSON.stringify(preferencias)}`)
    await ir()
    const vuelta = await cuenta()
    if (vuelta.marcas || vuelta.patentes) falla(`al volver a entrar: ${JSON.stringify(vuelta)}`)
    await abrirHerramientas()
    await p.locator('[data-prueba="mapa-alternar-alertas"]').filter({ visible: true }).first().click(); await p.waitForTimeout(800)
    const otra = await cuenta()
    if (!otra.marcas) falla("encender alertas no las vuelve a mostrar")
    console.log(`  ${nombre.padEnd(9)} ${JSON.stringify(antes)} → apagados ${JSON.stringify(apagado)} → al volver ${JSON.stringify(vuelta)} → alertas ${otra.marcas}`)
  } catch (e) {
    await p.screenshot({ path: `/salida/mapa-controles-${nombre}.png` }).catch(() => {})
    falla(String(e.message).split("\n")[0])
  }
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK mapa_controles")
