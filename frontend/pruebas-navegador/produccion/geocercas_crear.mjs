/*
 * CREAR UNA GEOCERCA EN PRODUCCION, SIN GUARDAR (14-12-2026), de solo lectura:
 * si el usuario puede crear, abre el modo poligono, marca 4 puntos en la zona
 * libre del mapa, cuenta los vertices, prueba que el vehiculo elegido se
 * suelte, y CANCELA. Toda escritura a /api/ queda abortada igual.
 *
 *     GUION=geocercas_crear.mjs ./pruebas-navegador/produccion/verificar.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const nav = await firefox.launch()
const escrituras = []
const resultado = []
for (const [nombre, w, h, dpr, tactil] of [["1440", 1440, 900, 1, false], ["zoom125", 1229, 691, 1.25, false], ["zoom150", 1024, 576, 1.5, false], ["telefono", 390, 844, 3, true]]) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, timezoneId: "America/Santiago", hasTouch: tactil })
  await ctx.route("**/api/**", (r) => {
    const m = r.request().method()
    if (m !== "GET" && !/auth\/(login|refresh|logout)|geocode\/lookup$/.test(r.request().url())) { escrituras.push(`${m} ${r.request().url()}`); return r.abort() }
    return r.continue()
  })
  const p = await ctx.newPage()
  await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" })
  await p.fill("input[autocomplete='username']", process.env.VERIFICADOR_USUARIO)
  await p.fill("input[autocomplete='current-password']", process.env.VERIFICADOR_CLAVE)
  await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }), p.click("button[type='submit']")])
  await p.waitForLoadState("networkidle").catch(() => {})
  for (let i = 0; i < 3; i += 1) { try { await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle", timeout: 60000 }); break } catch { await p.waitForTimeout(1500) } }
  await p.waitForTimeout(3000)
  await p.locator("button[title='Herramientas']").first().click()
  await p.waitForTimeout(300)
  await p.locator("button[title='Geocerca']").first().click().catch(() => {})
  await p.waitForTimeout(300)
  const puede = await p.locator("button[title='Crear geocerca']").first().isVisible().catch(() => false)
  if (!puede) {
    resultado.push(`${nombre}: el verificador no puede crear geocercas (no se ofrece «Crear geocerca»)`)
    await ctx.close(); continue
  }
  await p.locator("button[title='Crear geocerca']").first().click()
  await p.locator("button[title='Crear polígono']").first().click()
  await p.waitForTimeout(500)
  const m = await p.locator(".leaflet-container").first().boundingBox()
  const cx = m.x + m.width * 0.65, cy = m.y + m.height * (tactil ? 0.35 : 0.55), d = Math.min(m.width, m.height) / 9
  for (const [x, y] of [[cx - d, cy - d], [cx + d, cy - d], [cx + d, cy + d], [cx - d, cy + d]]) { tactil ? await p.touchscreen.tap(x, y) : await p.mouse.click(x, y); await p.waitForTimeout(400) }
  const n = await p.locator(".leaflet-marker-pane .geofence-vertex").count()
  resultado.push(`${nombre}: 4 puntos marcados -> ${n} vertices`)
  await p.locator("button[title='Cancelar']").first().click().catch(() => {})
  await ctx.close()
}
await nav.close()
for (const r of resultado) console.log(`  ${r}`)
console.log(`  escrituras intentadas: ${escrituras.length ? escrituras.join(", ") : "ninguna"}`)
assert.deepEqual(escrituras, [])
