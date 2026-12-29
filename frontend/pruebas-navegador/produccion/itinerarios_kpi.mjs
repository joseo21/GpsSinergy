/*
 * LOS KPI DE ITINERARIOS SIGUEN AL PERIODO (10-12-2026), de solo lectura.
 *
 * En Flota → Itinerarios, con HWFY29: busca con el periodo por defecto,
 * cambia a «Ayer» con el atajo, escribe los ultimos 30 dias a mano, y al final
 * aprieta dos atajos seguidos rapido. En cada paso anota los cuatro KPI y
 * compara Movimiento y Detenido con lo que /api/viajes le contesto a la
 * pantalla para ESE periodo (es su fuente), y exige que el pedido lleve la
 * empresa: sin ella la API contestaba otra y los dos KPI decian 0.
 *
 *     GUION=itinerarios_kpi.mjs ./pruebas-navegador/produccion/verificar.sh
 *     EXIGIR=0 ...   solo anota (para medir el «antes»)
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const EXIGIR = process.env.EXIGIR !== "0"
const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: "America/Santiago" })
await ctx.route("**/api/**", (r) => (r.request().method() !== "GET" && !/auth\/(login|refresh|logout)|geocode\/lookup$/.test(r.request().url()) ? r.abort() : r.continue()))
const p = await ctx.newPage()
const viajes = []
p.on("response", async (r) => {
  if (!/\/api\/viajes\?/.test(r.url())) return
  try { viajes.push({ url: new URL(r.url()), cuerpo: await r.json() }) } catch { /* no json */ }
})
await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" })
await p.fill("input[autocomplete='username']", process.env.VERIFICADOR_USUARIO)
await p.fill("input[autocomplete='current-password']", process.env.VERIFICADOR_CLAVE)
await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }), p.click("button[type='submit']")])
await p.waitForLoadState("networkidle").catch(() => {})
for (let i = 0; i < 3; i += 1) { try { await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle", timeout: 60000 }); break } catch { await p.waitForTimeout(1500) } }
await p.waitForTimeout(3000)
await p.locator('[data-prueba="solapa-itinerarios"]').click()
await p.waitForTimeout(1200)

// SOLO HWFY29: lo que ya viniera marcado se desmarca.
await p.locator('[data-prueba="abrir-vehiculos"]').click()
await p.waitForTimeout(600)
// «Quitar» y despues HWFY29: el «✓» esta en el DOM aunque no este marcado.
await p.getByRole("button", { name: "Quitar", exact: true }).click()
await p.locator('[data-prueba^="vehiculo-"]').filter({ hasText: /HWFY29/ }).first().click()
await p.locator('[data-prueba="abrir-vehiculos"]').click()
await p.waitForTimeout(300)

// La franja delgada (29-12-2026): valor y rotulo en una linea, se leen por atributo.
const kpi = () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll("[data-prueba='kpi-itinerario']")]
  .map((a) => [a.dataset.rotulo.toLowerCase(), a.dataset.valor])))
const minutos = (t) => { const h = /(\d+)\s*h/.exec(t || ""); const m = /(\d+)\s*min/.exec(t || ""); return (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0) }
const filas = []
const anotar = async (etapa) => {
  await p.waitForTimeout(800)
  await p.locator('[data-prueba="kpi-listos"]').waitFor({ timeout: 60000 })
  await p.waitForTimeout(500)
  const k = await kpi()
  const v = viajes.at(-1)
  const resumen = v?.cuerpo?.resumen || []
  const api = {
    desde: v?.url.searchParams.get("desde"), hasta: v?.url.searchParams.get("hasta"),
    empresa: v?.url.searchParams.get("empresa"),
    marcha: Math.round(resumen.reduce((t, x) => t + (x.segundosEnMarcha || 0), 0) / 60),
    detenido: Math.round(resumen.reduce((t, x) => t + (x.segundosDetenido || 0), 0) / 60),
  }
  const coincide = Math.abs(minutos(k.movimiento) - api.marcha) <= 1 && Math.abs(minutos(k.detenido) - api.detenido) <= 1
  filas.push({ etapa, k, api, coincide })
  console.log(`  ${etapa.padEnd(26)} ${api.desde}..${api.hasta} · Distancia ${k.distancia} · Movimiento ${k.movimiento} · Detenido ${k.detenido} · Vel. máx ${k["velocidad máxima"]}`)
  console.log(`  ${"".padEnd(26)} API (empresa=${api.empresa}): marcha ${api.marcha} min · detenido ${api.detenido} min · ${coincide ? "COINCIDE" : "NO coincide"}`)
}
await p.getByRole("button", { name: /^Buscar/ }).first().click()
await anotar("periodo por defecto (Hoy)")
await p.getByRole("button", { name: "Ayer", exact: true }).click()
await anotar("atajo «Ayer»")
await p.getByRole("button", { name: "Fecha", exact: true }).click()
await p.waitForTimeout(300)
const dia = (n) => new Date(Date.now() - n * 864e5).toLocaleDateString("sv-SE", { timeZone: "America/Santiago" })
await p.locator('input[data-campo-fecha]').nth(0).fill(dia(30))
await p.locator('input[data-campo-fecha]').nth(1).fill(dia(0))
await anotar("a mano: ultimos 30 dias")
// Dos atajos seguidos, rapido: tiene que quedar el ULTIMO.
await p.getByRole("button", { name: "Esta semana", exact: true }).click()
await p.getByRole("button", { name: "Ayer", exact: true }).click()
await anotar("rapido: Esta semana y Ayer")
await nav.close()

const fallas = []
const [hoy, ayer, treinta, rapido] = filas
if (JSON.stringify(ayer.k) === JSON.stringify(hoy.k)) fallas.push("con «Ayer» los KPI no cambiaron")
if (JSON.stringify(treinta.k) === JSON.stringify(ayer.k)) fallas.push("con 30 dias escritos a mano los KPI no cambiaron")
for (const f of filas) {
  if (!f.coincide) fallas.push(`${f.etapa}: Movimiento/Detenido no coinciden con la API`)
  if (f.api.empresa !== "company-001") fallas.push(`${f.etapa}: /api/viajes sin la empresa (empresa=${f.api.empresa})`)
  if (/\d\.\d km/.test(f.k.distancia || "")) fallas.push(`${f.etapa}: la distancia con punto decimal («${f.k.distancia}»)`)
  if (!/^0(,0)? km$/.test(f.k.distancia || "") && f.k["velocidad máxima"] === "0 km/h") fallas.push(`${f.etapa}: velocidad maxima 0 km/h con ${f.k.distancia} recorridos`)
}
if (rapido.api.desde !== ayer.api.desde || JSON.stringify(rapido.k) !== JSON.stringify(ayer.k)) fallas.push("rapido: no quedo el ultimo periodo («Ayer»)")
console.log(fallas.length ? `  FALLAS:\n    ${fallas.join("\n    ")}` : "  OK: los KPI siguen al periodo y coinciden con la API")
if (EXIGIR) assert.deepEqual(fallas, [], "los KPI de Itinerarios siguen al periodo")
