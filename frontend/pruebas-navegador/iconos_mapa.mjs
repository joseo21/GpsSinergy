/*
 * EL MAPA CON ICONOS Y COLORES PERSONALIZADOS (30-12-2026, funcion a864202d),
 * en los cinco tamaños: con el interruptor de la empresa encendido, el vehiculo
 * con `colorIcono` se dibuja con la carroceria pintada (una imagen data:) y con
 * su icono propio; apagado, todos como siempre (los PNG del bundle).
 *
 *     SPEC=iconos_mapa.mjs ./pruebas-navegador/correr_descarga_firefox.sh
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
  for (const encendido of [true, false]) {
    const falla = (t) => fallas.push(`${nombre} ${encendido ? "encendido" : "apagado"}: ${t}`)
    const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
    const p = await ctx.newPage()
    let pintadoId = null
    await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
    await ctx.route("**/api/**", (r) => {
      const q = r.request(); const u = new URL(q.url())
      const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
      if (u.pathname === "/api/iconos-personalizados") return json({ activo: encendido })
      const c = para(q.url(), q.postData())
      if (u.pathname === "/api/assets" && Array.isArray(c)) {
        const i = c.findIndex((a) => Number.isFinite(Number(a.lat)) && Number(a.lat) !== 0)
        if (i >= 0) { pintadoId = c[i].id; c[i] = { ...c[i], colorIcono: "#dc2626", mapIcon: "vehicle-bus" } }
      }
      return json(c)
    })
    try {
      const g = () => p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" })
      await g().catch(g)
      await p.waitForTimeout(3000)
      const m = await p.evaluate(() => {
        const imgs = [...document.querySelectorAll(".sinergy-vehicle-marker__image")].map((e) => e.style.backgroundImage)
        return { total: imgs.length, pintados: imgs.filter((s) => /data:image/.test(s)).length, bus: imgs.filter((s) => /bus/.test(s)).length }
      })
      if (!m.total) throw new Error("el mapa no dibujó vehículos")
      if (encendido) {
        const el = p.locator(".sinergy-vehicle-marker__image").filter({ has: p.locator("xpath=.") }).nth(0)
        const pint = await p.evaluateHandle(() => [...document.querySelectorAll(".sinergy-vehicle-marker__image")].find((e) => /data:image/.test(e.style.backgroundImage)))
        const caja = await pint.asElement()?.boundingBox()
        if (caja) await p.screenshot({ path: `/salida/iconos-mapa-${nombre}.png`, clip: { x: Math.max(0, caja.x - 30), y: Math.max(0, caja.y - 30), width: caja.width + 60, height: caja.height + 60 } }).catch(() => {})
      }
      if (encendido && m.pintados !== 1) falla(`${m.pintados} pintados de ${m.total} (esperaba 1)`)
      const tabla = await p.evaluate(() => {
        const imgs = [...document.querySelectorAll('img[data-prueba="flota-icono"]')]
        return { total: imgs.length, pintados: imgs.filter((i) => i.src.startsWith("data:image")).length }
      })
      if (encendido && (!tabla.total || tabla.pintados !== 1)) falla(`la tabla: ${JSON.stringify(tabla)}`)
      if (!encendido && tabla.total) falla(`apagado la tabla muestra ${tabla.total} íconos`)
      if (!encendido && m.pintados) falla(`apagado hay ${m.pintados} pintados`)
      console.log(`  ${nombre.padEnd(9)} ${encendido ? "encendido" : "apagado  "} ${m.total} vehículos, ${m.pintados} pintado(s)${pintadoId ? ` (${pintadoId})` : ""}`)
    } catch (e) {
      await p.screenshot({ path: `/salida/iconos-mapa-${nombre}-${encendido}.png` }).catch(() => {})
      falla(String(e.message).split("\n")[0])
    }
    await ctx.close()
  }
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK iconos_mapa")
