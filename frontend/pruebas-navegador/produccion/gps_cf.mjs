/*
 * LA PLATAFORMA POR CLOUDFRONT (prueba gps-cf, 24-11-2026), con el
 * verificador y de SOLO LECTURA (mismo candado que verificar.mjs): el
 * ingreso, Flota, el tiempo real (/ws/live) y la DESCARGA de un informe, y
 * que ningun pedido salga a otro nombre -- si el bundle trajera la url de
 * produccion fija, la pagina vendria por CloudFront y la API iria directo.
 */
import assert from "node:assert/strict"
import { firefox } from "playwright"

const BASE = process.env.BASE_URL || "https://gps-cf.sinergychile.cl"
const HOST = new URL(BASE).host
const EMPRESA = process.env.VERIFICADOR_EMPRESA || "company-001"
const PERMITIDAS = /\/api\/auth\/(login|refresh|logout)|\/api\/geocode\/lookup$/
const bloqueadas = []
const otrosNombres = new Set()
const errores = []
let pops = new Set()

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
await ctx.route("**/api/**", (r) => {
  const q = r.request()
  if (q.method() !== "GET" && !PERMITIDAS.test(q.url())) {
    bloqueadas.push(`${q.method()} ${new URL(q.url()).pathname}`)
    return r.abort()
  }
  return r.continue()
})
const p = await ctx.newPage()
p.on("pageerror", (e) => errores.push(e.message))
p.on("request", (q) => {
  const u = new URL(q.url())
  if ((u.pathname.startsWith("/api/") || u.pathname.startsWith("/ws/")) && u.host !== HOST) otrosNombres.add(u.host)
})
p.on("response", (r) => {
  const pop = r.headers()["x-amz-cf-pop"]
  if (pop && new URL(r.url()).pathname.startsWith("/api/")) pops.add(pop)
})
const marcos = { n: 0, url: "" }
p.on("websocket", (ws) => {
  if (!ws.url().includes("/ws/live")) return
  marcos.url = ws.url()
  ws.on("framereceived", () => (marcos.n += 1))
})

// 1 · el ingreso
await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" })
await p.fill("input[autocomplete='username']", process.env.VERIFICADOR_USUARIO)
await p.fill("input[autocomplete='current-password']", process.env.VERIFICADOR_CLAVE)
await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }), p.click("button[type='submit']")])
console.log(`  ingreso: ok (${new URL(p.url()).pathname})`)

const ir = async (ruta) => {
  for (let i = 1; i <= 3; i += 1) {
    await p.waitForLoadState("networkidle").catch(() => {})
    try { await p.goto(`${BASE}/app/${EMPRESA}/${ruta}`, { waitUntil: "networkidle", timeout: 60000 }); break }
    catch (e) { if (i === 3) throw e; await p.waitForTimeout(1500) }
  }
}

// 2 · Flota y el tiempo real
await ir("activos")
await p.locator("tbody tr[data-activo-id]").first().waitFor({ timeout: 60000 })
const filas = await p.locator("tbody tr[data-activo-id]").count()
await p.waitForTimeout(20000)
console.log(`  Flota: ${filas} filas · tiempo real: ${marcos.n} mensajes en ~20 s por ${marcos.url.replace(/\?.*/, "")}`)
assert.ok(filas > 0, "Flota muestra vehiculos")
assert.ok(marcos.url.startsWith(`wss://${HOST}/ws/live`), `el tiempo real va por ${HOST} (${marcos.url})`)
assert.ok(marcos.n > 0, "el tiempo real manda mensajes")

// 3 · un informe descargado
await ir("informes")
await p.waitForSelector("main article", { timeout: 60000 })
await p.locator("main article", { hasText: "Kilometraje diario" }).first().locator("button", { hasText: "Ejecutar" }).click()
await p.waitForTimeout(2500)
const generar = p.getByRole("button", { name: /^(Generar|Ejecutar)( informe)?$/i }).last()
if (await generar.count()) await generar.click().catch(() => {})
const exportar = p.getByRole("button", { name: /Exportar PDF/i }).first()
await exportar.waitFor({ timeout: 120000 })
const [descarga] = await Promise.all([p.waitForEvent("download", { timeout: 120000 }), exportar.click()])
const ruta = await descarga.path()
const { readFileSync } = await import("node:fs")
const bytes = readFileSync(ruta)
console.log(`  informe: «${descarga.suggestedFilename()}», ${bytes.length} bytes, empieza con ${bytes.subarray(0, 5).toString()}`)
assert.equal(bytes.subarray(0, 5).toString(), "%PDF-", "la descarga es un PDF")

console.log(`  puntos de CloudFront que contestaron la API: ${[...pops].join(", ") || "ninguno"}`)
console.log(`  pedidos a la API por otro nombre: ${[...otrosNombres].join(", ") || "ninguno"}`)
console.log(`  escrituras bloqueadas: ${bloqueadas.join(", ") || "ninguna"} · errores de pagina: ${errores.length}`)
assert.equal(otrosNombres.size, 0, "toda la API va por el mismo nombre")
assert.ok(pops.size > 0, "la API paso por CloudFront")
assert.equal(bloqueadas.length, 0, "no intento escribir")
assert.equal(errores.length, 0, `sin errores de pagina: ${errores.join(" | ")}`)
await nav.close()
console.log("  OK: gps-cf funciona por CloudFront")
