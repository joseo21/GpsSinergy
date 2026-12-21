/*
 * TANDA 3 DE PENDIENTES (17-12-2026): ITINERARIOS Y MAPA.
 *
 *   DESFASE  con el navegador en hora de Chile, en UTC y en Tokio, el
 *            itinerario de un día pide a la API ESE día de Chile: de 00:00 a
 *            00:00 del siguiente (en diciembre, 03:00Z a 03:00Z). Con el
 *            navegador en UTC pedía de las 21:00 del día anterior a las 21:00
 *            de ese día y perdía de 21:00 a 23:59 (medido en producción el
 *            20-12: 2.358 puntos en vez de 2.815). Lo mismo las alertas.
 *   MAPA     en 1.440, 1.024, zoom 125/150 % y teléfono: achicar y agrandar
 *            la ventana, ocultar la barra compacta y arrastrar el panel. El
 *            mapa llena su caja, sin sitios sin tesela, y conserva la vista
 *            (un vehículo sigue a la misma distancia del centro).
 *
 *     SPEC=itinerario_mapa.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const DIA = "2026-12-20"
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/58BAwAI/AL+hc2rNAAAAABJRU5ErkJggg==", "base64")
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
  .filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))

const nav = await firefox.launch()
const fallas = []
const contexto = async (opciones) => {
  const ctx = await nav.newContext({ locale: "es-CL", ...opciones })
  const pedidos = []
  await ctx.route("**/*", (r) => {
    const u = r.request().url()
    if (/tile\.openstreetmap|arcgisonline/.test(u)) return r.fulfill({ status: 200, contentType: "image/png", body: PNG })
    return u.startsWith(BASE) ? r.continue() : r.abort()
  })
  await ctx.route("**/api/**", (r) => {
    const u = new URL(r.request().url())
    pedidos.push({ ruta: u.pathname, query: Object.fromEntries(u.searchParams) })
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(r.request().url(), r.request().postData())) })
  })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  return { ctx, p, pedidos, errores }
}

// ── DESFASE: el día de Chile, con cualquier reloj de navegador ──
for (const zona of ["America/Santiago", "UTC", "Asia/Tokyo"]) {
  const { ctx, p, pedidos, errores } = await contexto({ viewport: { width: 1440, height: 900 }, timezoneId: zona })
  const ir = () => p.goto(`${BASE}/app/company-001/activos?ver=itinerario&equipo=1&fecha=${DIA}`, { waitUntil: "networkidle" })
  await ir().catch(ir)
  await p.waitForTimeout(2500)
  for (const ruta of ["/api/history", "/api/alertas"]) {
    const q = pedidos.filter((x) => x.ruta === ruta && x.query.desde).at(-1)?.query
    if (!q) { fallas.push(`${zona}: el itinerario no pidió ${ruta}`); continue }
    if (q.desde !== "2026-12-20T03:00:00.000Z" || q.hasta !== "2026-12-21T03:00:00.000Z")
      fallas.push(`${zona}: ${ruta} pide ${q.desde} → ${q.hasta} (tiene que ser el 20-12 de Chile: 03:00Z → 03:00Z)`)
  }
  if (errores.length) fallas.push(`${zona}: ${errores.join(" | ").slice(0, 200)}`)
  console.log(`  navegador en ${zona.padEnd(16)} el itinerario del ${DIA} pide el día de Chile`)
  await ctx.close()
}

// ── MAPA: llena su caja y conserva la vista ──
const medir = (p) => p.evaluate(() => {
  const c = document.querySelector(".leaflet-container")
  if (!c) return null
  const r = c.getBoundingClientRect()
  const padre = c.parentElement.getBoundingClientRect()
  const tiles = [...document.querySelectorAll("img.leaflet-tile-loaded")].map((t) => t.getBoundingClientRect())
  let sin = 0
  for (let i = 1; i < 12; i += 1) for (let j = 1; j < 12; j += 1) {
    const x = r.left + (r.width * i) / 12, y = r.top + (r.height * j) / 12
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue
    if (!tiles.some((t) => x >= t.left && x <= t.right && y >= t.top && y <= t.bottom)) sin += 1
  }
  const m = document.querySelector(".leaflet-marker-icon, path.leaflet-interactive")
  const mr = m?.getBoundingClientRect()
  return {
    w: Math.round(r.width), h: Math.round(r.height),
    hueco: Math.round(Math.max(Math.abs(padre.width - r.width), Math.abs(padre.height - r.height))),
    sin,
    off: mr ? [Math.round(mr.left + mr.width / 2 - (r.left + r.width / 2)), Math.round(mr.top + mr.height / 2 - (r.top + r.height / 2))] : null,
  }
})
for (const [ancho, w, h, dpr] of ANCHOS) {
  const { ctx, p, errores } = await contexto({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const falla = (t) => fallas.push(`mapa ${ancho}: ${t}`)
  try {
    const ir = () => p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" })
    await ir().catch(ir)
    await p.waitForTimeout(2500)
    // En pantallas angostas el mapa va debajo de la lista: se lo trae a la vista.
    await p.locator(".leaflet-container").scrollIntoViewIfNeeded().catch(() => {})
    await p.waitForTimeout(500)
    const base = await medir(p)
    if (!base) { falla("no hay mapa"); continue }
    const revisar = async (paso) => {
      await p.waitForTimeout(700)
      const m = await medir(p)
      if (!m) return falla(`${paso}: el mapa desapareció`)
      if (m.hueco > 3) falla(`${paso}: el mapa no llena su caja (${m.hueco} px)`)
      if (m.sin) falla(`${paso}: ${m.sin} puntos del mapa sin tesela`)
      if (base.off && m.off && (Math.abs(m.off[0] - base.off[0]) > 3 || Math.abs(m.off[1] - base.off[1]) > 3))
        falla(`${paso}: se perdió la vista (el vehículo pasó de ${base.off} a ${m.off} del centro)`)
    }
    // achicar y agrandar la ventana
    const [chico, grande] = w > 500 ? [[Math.round(w * 0.75), Math.round(h * 0.85)], [w, h]] : [[844, 390], [w, h]]
    await p.setViewportSize({ width: chico[0], height: chico[1] }); await revisar(`ventana ${chico.join("x")}`)
    await p.setViewportSize({ width: grande[0], height: grande[1] }); await revisar(`ventana ${grande.join("x")}`)
    // la barra compacta
    const ocultar = p.getByRole("button", { name: "Ocultar barra compacta" }).filter({ visible: true })
    if (await ocultar.count()) {
      await ocultar.first().click(); await revisar("barra compacta oculta")
      const mostrar = p.getByRole("button", { name: /Mostrar barra compacta|barra compacta/ }).filter({ visible: true })
      if (await mostrar.count()) { await mostrar.first().click(); await revisar("barra compacta de vuelta") }
    }
    // arrastrar el panel de Flota
    const barra = p.locator("[data-prueba='barra-panel']").filter({ visible: true })
    if (await barra.count()) {
      const b = await barra.first().boundingBox()
      await p.mouse.move(b.x + b.width / 2, b.y + 200)
      await p.mouse.down(); await p.mouse.move(b.x + 250, b.y + 200, { steps: 8 }); await p.mouse.up()
      await revisar("panel arrastrado")
    }
    if (errores.length) falla(errores.join(" | ").slice(0, 200))
    console.log(`  mapa ${ancho.padEnd(9)} ventana, barra compacta y panel: llena su caja y conserva la vista`)
  } catch (e) { falla(String(e.message).split("\n")[0]) }
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log(`OK itinerario_mapa (3 zonas, ${ANCHOS.length} anchos)`)
