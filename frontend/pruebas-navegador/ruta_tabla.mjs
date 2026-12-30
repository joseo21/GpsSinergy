/*
 * «CÓMO LLEGAR A UNA GEOCERCA» (30-12-2026, pendiente 9ed4cf8d), en los cinco
 * tamaños: se abre tambien desde la TABLA de activos (clic derecho en la fila) y
 * la ruta va al mapa de al lado; el panel marca la «Más cercana», la distancia
 * va en una etiqueta y con mas de 6 geocercas hay un buscador.
 *
 *     SPEC=ruta_tabla.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
const GEOCERCAS = ["Bodega Norte", "Bodega Sur", "Planta Maipú", "Patio Central", "Taller Quilicura", "Cliente Lampa", "Puerto San Antonio", "Faena Los Andes"]
  .map((name, i) => ({ id: `geofence-${i + 1}`, name, type: "circle", active: true, companyId: "company-001",
    center: { lat: -33.44 + i * 0.05, lng: -70.65 + i * 0.03 }, radius: 300 }))
const nav = await firefox.launch()
const fallas = []
for (const [nombre, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${nombre}: ${t}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request(); const u = new URL(q.url())
    const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
    if (u.pathname === "/api/geofences" && q.method() === "GET") return json(GEOCERCAS)
    return json(para(q.url(), q.postData()))
  })
  try {
    const g = () => p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" })
    await g().catch(g)
    await p.waitForTimeout(2500)
    await p.locator("tbody tr[data-activo-id]").first().click({ button: "right" }); await p.waitForTimeout(400)
    const accion = p.getByText("Cómo llegar a una geocerca").filter({ visible: true })
    if (!(await accion.count())) throw new Error("el menú de la fila no ofrece «Cómo llegar»")
    await accion.first().click(); await p.waitForTimeout(1000)
    const panel = p.locator('[data-prueba="ruta-panel"]')
    if (!(await panel.isVisible())) throw new Error("no se abrió el panel en el mapa")
    if ((await p.locator('[data-prueba="ruta-mas-cercana"]').count()) !== 1) falla("no marca una «Más cercana»")
    const buscar = p.locator('[data-prueba="ruta-buscar"]')
    await buscar.fill("maipu"); await p.waitForTimeout(200)
    const filas = await panel.locator("button").filter({ hasText: /Planta|Bodega|Patio|Taller|Cliente|Puerto|Faena/ }).allInnerTexts()
    if (filas.length !== 1 || !/Planta Maipú/.test(filas[0])) falla(`buscar «maipu»: ${filas.join(" | ")}`)
    console.log(`  ${nombre.padEnd(9)} desde la tabla abre el panel en el mapa · más cercana marcada · «maipu» → ${filas.length} (${(filas[0] || "").split("\n")[0]})`)
  } catch (e) {
    await p.screenshot({ path: `/salida/ruta-tabla-${nombre}.png` }).catch(() => {})
    falla(String(e.message).split("\n")[0])
  }
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK ruta_tabla")
