/*
 * LA FLOTA MUESTRA SUS VEHICULOS EN EL MAPA (01-12-2026), de solo lectura,
 * y /api/live de cada empresa del verificador: con vehiculos su lista, sin
 * vehiculos [] (no 503).
 *     GUION=flota_mapa.mjs ./pruebas-navegador/produccion/verificar.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"
const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
await ctx.route("**/api/**", (r) => (r.request().method() !== "GET" && !/auth\/(login|refresh|logout)|geocode\/lookup$/.test(r.request().url()) ? r.abort() : r.continue()))
const p = await ctx.newPage()
await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" })
await p.fill("input[autocomplete='username']", process.env.VERIFICADOR_USUARIO)
await p.fill("input[autocomplete='current-password']", process.env.VERIFICADOR_CLAVE)
await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }), p.click("button[type='submit']")])
await p.waitForLoadState("networkidle").catch(() => {})
for (let i = 0; i < 3; i += 1) { try { await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle", timeout: 60000 }); break } catch { await p.waitForTimeout(1500) } }
await p.waitForTimeout(4000)
const marcadores = await p.locator(".leaflet-marker-icon, path.leaflet-interactive").count()
const vivo = await p.evaluate(async () => Promise.all([1, 35].map(async (t) => {
  const r = await fetch(`/api/live?tenant_id=${t}`, { credentials: "include" })
  const cuerpo = r.ok ? await r.json() : await r.text()
  return `tenant ${t}: ${r.status} ${Array.isArray(cuerpo) ? cuerpo.length + " vehiculos" : String(cuerpo).slice(0, 60)}`
})))
console.log(`  Flota de Sinergy Interno: ${marcadores} vehiculos dibujados en el mapa`)
for (const v of vivo) console.log(`  /api/live ${v}`)
assert.ok(marcadores > 0, "la Flota muestra vehiculos en el mapa")
await nav.close()
console.log("  OK")
