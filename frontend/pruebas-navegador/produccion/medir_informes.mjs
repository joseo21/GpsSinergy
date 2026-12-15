/*
 * CUANTO TARDA CADA INFORME CON TODA LA FLOTA Y 7 DIAS (15-12-2026), de solo
 * lectura en produccion. Para cada uno de los 17: sin elegir vehiculos (son
 * todos), «7 días», Generar, y se mide
 *
 *   api      desde que sale el pedido del informe hasta su ultimo byte
 *   armado   desde ahi hasta que el documento esta en pantalla (el visor del
 *            PDF con su archivo, o la tabla/Excel)
 *   total    desde Generar
 *
 * Mas los otros pedidos que el informe hace (direcciones, estimaciones).
 *
 *     GUION=medir_informes.mjs ./pruebas-navegador/produccion/verificar.sh
 */
import { firefox } from "playwright"

const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const TOPE_S = Number(process.env.TOPE_S || 600)
const TODOS = ["Kilometraje diario", "Kilometraje diario — informe profesional", "Excesos de velocidad",
  "Excesos de velocidad — informe profesional", "Horas de motor y ralentí", "Horas de motor y ralentí — informe profesional",
  "Consumo de combustible", "Consumo de combustible — informe profesional", "Temperatura de carga",
  "Temperatura de carga — informe profesional", "Registro de temperatura", "Eventos de reglas",
  "Eventos de reglas — informe profesional", "Visitas a geocercas", "Visitas a geocercas — informe profesional",
  "Viajes y detenciones", "Viajes y detenciones — informe profesional"]
const NOMBRES = (process.env.INFORMES || "").split(",").map((x) => x.trim()).filter(Boolean)
const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
await ctx.route("**/api/**", (r) => (r.request().method() !== "GET" && !/auth\/(login|refresh|logout)|geocode\/lookup$/.test(r.request().url()) ? r.abort() : r.continue()))
const p = await ctx.newPage()
let pedidos = []
p.on("request", (r) => { if (/\/api\//.test(r.url())) pedidos.push({ url: r.url(), t0: Date.now(), t1: null, bytes: 0, r }) })
p.on("requestfinished", async (r) => {
  const x = pedidos.find((q) => q.r === r); if (!x) return
  x.t1 = Date.now(); try { x.bytes = (await r.sizes()).responseBodySize } catch { /* */ }
})
await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" })
await p.fill("input[autocomplete='username']", process.env.VERIFICADOR_USUARIO)
await p.fill("input[autocomplete='current-password']", process.env.VERIFICADOR_CLAVE)
await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }), p.click("button[type='submit']")])
await p.waitForLoadState("networkidle").catch(() => {})
const seg = (ms) => (ms / 1000).toFixed(1)
for (const nombre of NOMBRES.length ? NOMBRES : TODOS) {
  try {
    for (let i = 0; i < 3; i += 1) { try { await p.goto(`${BASE}/app/company-001/informes`, { waitUntil: "networkidle", timeout: 60000 }); break } catch { await p.waitForTimeout(1500) } }
    const tarjeta = p.locator("article, div").filter({ has: p.getByText(nombre, { exact: true }) }).filter({ has: p.getByRole("button", { name: "Ejecutar" }) }).last()
    await tarjeta.getByRole("button", { name: "Ejecutar" }).click()
    await p.locator('[data-prueba="dialogo-ejecutar"]').waitFor({ timeout: 30000 })
    await p.waitForTimeout(2500)
    await p.locator('[data-prueba="atajos-periodo"] button', { hasText: /7 d/ }).first().click().catch(() => {})
    // Eventos de reglas: todas las reglas.
    for (const c of await p.locator('[data-prueba^="regla-"]').all()) await c.check().catch(() => {})
    await p.waitForTimeout(1500)
    const gen = p.locator('[data-prueba="generar"]').first()
    if (await gen.isDisabled()) {
      const motivo = (await p.locator('[data-prueba="dialogo-ejecutar"]').innerText()).split("\n").filter((l) => /no entra|tope|demasiad|acot|reduc|máximo|maximo/i.test(l)).join(" / ")
      console.log(`  ${nombre} | no se puede generar | ${motivo || "Generar deshabilitado"}`)
      continue
    }
    pedidos = []
    const t0 = Date.now()
    await gen.click()
    const listo = await p.waitForFunction(() => {
      const f = document.querySelector('iframe[title="Vista previa del PDF"]')
      if (f?.getAttribute("src")) return true
      return [...document.querySelectorAll("button")].some((b) => /^exportar (pdf|excel)$/i.test(b.innerText.trim()) && !b.disabled && b.offsetParent)
    }, null, { timeout: TOPE_S * 1000, polling: 250 }).then(() => true).catch(() => false)
    const total = Date.now() - t0
    const deInforme = pedidos.filter((q) => /\/api\/(informes|viajes|combustible)\//.test(q.url) && !/opciones|estimacion|\/equipos/.test(q.url))
    const api = deInforme.length ? Math.max(...deInforme.map((q) => (q.t1 || Date.now()) - t0)) : 0
    const geocode = pedidos.filter((q) => /geocode/.test(q.url))
    const mb = deInforme.reduce((a, q) => a + q.bytes, 0) / 1e6
    const otros = pedidos.filter((q) => !deInforme.includes(q) && !geocode.includes(q)).map((q) => new URL(q.url).pathname).filter((x, i, a) => a.indexOf(x) === i).slice(0, 4)
    console.log(`  ${nombre} | ${listo ? "listo" : `NO termino en ${TOPE_S} s`} | total ${seg(total)} s | api ${seg(api)} s (${deInforme.length} pedido(s), ${mb.toFixed(1)} MB) | armado ${seg(total - api)} s | direcciones ${geocode.length} | ${deInforme.map((q) => new URL(q.url).pathname).join(", ")} | otros ${otros.join(", ")}`)
  } catch (e) { console.log(`  ${nombre} | fallo | ${String(e.message).split("\n")[0]}`) }
}
await nav.close()
console.log("  FIN medicion")
