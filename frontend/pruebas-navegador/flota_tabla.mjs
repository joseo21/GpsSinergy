/*
 * LA TABLA DE FLOTA (29-12-2026, cuatro arreglos pedidos por José), en cinco
 * tamaños y en pantalla completa, con la API simulada:
 *
 *   1 nunca reportó   un equipo sin ningun reporte (llega en /api/live con
 *                     `ts` nulo) dice «Nunca reportó» y su ultimo reporte «-»,
 *                     no «hace instantes»
 *   2 ancho           la tabla llega al borde del panel y en pantalla completa
 *                     ocupa todo el ancho, sin media pantalla en blanco
 *   3 estado          la etiqueta se lee entera, o su forma corta con el globo
 *   4 direccion       dentro de una geocerca del grupo «Ciudades» la columna
 *                     dice la direccion real (o «—»), nunca el nombre del grupo
 *
 *     SPEC=flota_tabla.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
  .filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const DIRECCION = "Av. Alemania 0671, Temuco"
const nav = await firefox.launch()
const fallas = []
for (const [nombre, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${nombre}: ${t}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request()
    const u = new URL(q.url())
    const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
    // Camion 1 reporta hace 5 minutos; Camion 2 no reporto nunca.
    if (u.pathname === "/api/live") {
      return json([
        { imei: "865124072000001", ts: new Date(Date.now() - 300000).toISOString(), online: true, lat: -33.44, lon: -70.65, speed: 0, ignition: false },
        { imei: "865124072000002", ts: null, online: false, lat: null, lon: null },
      ])
    }
    if (u.pathname === "/api/assets" && q.method() === "GET") {
      const base = para(q.url(), q.postData())
      return json(base.map((a) => (a.id === "2" || a.id === "asset-2"
        ? { ...a, estado: "nunca", lat: null, lng: null, timestamp: null, lastReport: null }
        : { ...a, direccion: `Ultima ubicacion registrada de ${a.nombre}` })))
    }
    // La geocerca «Oficina Sinergy» del grupo «Ciudades», encima de Camion 1.
    if (u.pathname === "/api/geofences" && q.method() === "GET") {
      return json([{ id: "geofence-68", name: "Oficina Sinergy", groupName: "Ciudades", type: "circle", active: true,
        companyId: "company-001", center: { lat: -33.44, lng: -70.65 }, radius: 3000 }])
    }
    if (u.pathname === "/api/geocode/lookup") {
      const cuerpo = JSON.parse(q.postData() || "{}")
      return json(Object.fromEntries((cuerpo.coordinates || []).map((c) => [`${Math.round(c.lat * 1e4)},${Math.round(c.lon * 1e4)}`, DIRECCION])))
    }
    return json(para(q.url(), q.postData()))
  })
  try {
    const go = () => p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" })
    await go().catch(go)
    await p.waitForTimeout(3000)
    const fila = (texto) => p.locator('[data-prueba="tabla-flota"] tbody tr').filter({ hasText: texto }).first()
    const medir = async () => p.evaluate(() => {
      const tabla = document.querySelector('[data-prueba="tabla-flota"]')
      const caja = tabla.parentElement.getBoundingClientRect()
      const t = tabla.getBoundingClientRect()
      return { hueco: Math.round(caja.right - t.right), ancho: Math.round(t.width), caja: Math.round(caja.width) }
    })
    // ── 1 · nunca reportó ──
    const f2 = fila("Camión 2")
    const estado2 = await f2.locator('[data-prueba="estado-activo"]').getAttribute("title")
    const reporte2 = (await f2.locator("td").filter({ has: p.locator("[data-antiguedad]") }).innerText().catch(() => "")).trim()
    if (estado2 !== "Nunca reportó" || /hace/.test(reporte2)) falla(`nunca: estado «${estado2}», último reporte «${reporte2}»`)
    // ── 3 · la etiqueta entera o la corta, sin «…» ──
    const etiqueta = await f2.locator('[data-prueba="estado-activo"]').evaluate((el) => {
      const largo = el.querySelector('[data-prueba="estado-largo"]')
      const corto = el.querySelector('[data-prueba="estado-corto"]')
      const visible = getComputedStyle(largo).display !== "none" ? largo : corto
      return { texto: visible.textContent.trim(), cortado: visible.scrollWidth > visible.clientWidth + 1 || el.scrollWidth > el.clientWidth + 1 }
    })
    if (etiqueta.cortado || !["Nunca reportó", "Nunca"].includes(etiqueta.texto)) falla(`estado: «${etiqueta.texto}» cortado ${etiqueta.cortado}`)
    // ── el ultimo reporte de Camion 1 se lee entero ──
    const rep1 = await fila("Camión 1").locator("[data-antiguedad]").evaluate((el) => ({ texto: el.textContent.trim(), cortado: el.scrollWidth > el.clientWidth + 1 }))
    if (rep1.cortado || !/· hace/.test(rep1.texto)) falla(`reporte: «${rep1.texto}» cortado ${rep1.cortado}`)
    // ── 4 · la direccion real, no el grupo ──
    const dir1 = await fila("Camión 1").evaluate((tr) => [...tr.querySelectorAll("td")].map((td) => td.innerText.trim()))
    // Con «Usar geocerca como dirección» (encendido por defecto): «Oficina Sinergy» arriba y la direccion debajo (30-12-2026).
    if (dir1.some((t) => /Ciudades|Ultima ubicacion/.test(t)) || !dir1.some((t) => t === `Oficina Sinergy\n${DIRECCION}`)) falla(`direccion: ${dir1.join(" | ")}`)
    // ── 2 · ancho ──
    const panel = await medir()
    if (panel.hueco > 2) falla(`ancho: la tabla deja ${panel.hueco} px vacíos a la derecha (${panel.ancho} de ${panel.caja})`)
    await p.locator('[data-prueba="tabla-completa"]').filter({ visible: true }).first().click()
    await p.waitForTimeout(600)
    const completa = await medir()
    if (completa.hueco > 2 || completa.ancho < w * 0.85) falla(`completa: ${completa.ancho} px de ${w} (hueco ${completa.hueco})`)
    await p.screenshot({ path: `/salida/flota-tabla-${nombre}.png` })
    await p.keyboard.press("Escape")
    console.log(`  ${nombre.padEnd(9)} Camión 2 «${etiqueta.texto}» y último reporte «${reporte2}» · dirección «${(dir1.find((t) => t.includes(DIRECCION)) || "").replace("\n", " / ")}» · tabla ${panel.ancho}/${panel.caja} px, completa ${completa.ancho} px`)
  } catch (e) {
    await p.screenshot({ path: `/salida/flota-tabla-falla-${nombre}.png` }).catch(() => {})
    falla(String(e.message).split("\n")[0])
  }
  if (errores.length) falla(errores.join(" | "))
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK flota_tabla")
