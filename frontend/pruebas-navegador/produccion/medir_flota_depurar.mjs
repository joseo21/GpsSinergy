/*
 * CUANTO TARDA EN CARGAR FLOTA, EN PRODUCCION (23-11-2026).
 *
 * Con la sesion del verificador (solo lectura: todo lo que no sea GET se
 * aborta, salvo el ingreso y la consulta de direcciones), cada corrida en un
 * contexto NUEVO --sin cache del navegador--. Mide:
 *
 *   lista      desde que se pide la pagina hasta que se ve la primera fila
 *   quieta     hasta que deja de haber peticiones (networkidle)
 *   direcciones hasta que ninguna celda dice «Buscando dirección…»
 *
 * y anota cuantas peticiones salen, cuantos bytes llegan, y CADA servicio
 * externo que se llama: ninguno deberia ser de direcciones.
 *
 *     ./pruebas-navegador/produccion/medir_flota.sh
 */
import { firefox } from "playwright"

const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const EMPRESA = process.env.VERIFICADOR_EMPRESA || "company-001"
const PERMITIDAS = /\/api\/auth\/(login|refresh|logout)|\/api\/geocode\/lookup$/
const CORRIDAS = Number(process.env.CORRIDAS || 3)
const nav = await firefox.launch()

const una = async () => {
  const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.route("**/*", (r) => {
    const q = r.request()
    if (q.url().includes("/api/") && q.method() !== "GET" && !PERMITIDAS.test(q.url())) return r.abort()
    return r.continue()
  })
  const p = await ctx.newPage()
  const lookups = []
  if (process.env.DEPURAR) p.on("response", async (res) => {
    if (!res.url().includes("/api/geocode/lookup")) return
    const pedido = JSON.parse(res.request().postData() || "{}")
    const cuerpo = await res.json().catch(() => ({}))
    lookups.push({ t: Date.now(), pedidas: (pedido.coordinates || []).length, devueltas: Object.keys(cuerpo).length,
      muestra: (pedido.coordinates || []).slice(0, 2), claves: Object.keys(cuerpo).slice(0, 2) })
  })
  await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" })
  await p.fill("input[autocomplete='username']", process.env.VERIFICADOR_USUARIO)
  await p.fill("input[autocomplete='current-password']", process.env.VERIFICADOR_CLAVE)
  await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 }), p.click("button[type='submit']")])
  await p.waitForLoadState("networkidle").catch(() => {})
  const peticiones = []
  p.on("requestfinished", async (q) => {
    const s = await q.sizes().catch(() => ({ responseBodySize: 0 }))
    peticiones.push({ url: q.url(), bytes: s.responseBodySize || 0 })
  })
  await p.waitForTimeout(1500)
  const t0 = Date.now()
  // Justo despues del ingreso Firefox aborta el primer goto (NS_BINDING_ABORTED,
  // ya anotado para el verificador): se reintenta.
  for (let i = 0; i < 3; i += 1) {
    try { await p.goto(`${BASE}/app/${EMPRESA}/activos`, { waitUntil: "domcontentloaded" }); break }
    catch (e) { if (!/NS_BINDING_ABORTED/.test(String(e)) || i === 2) throw e; await p.waitForTimeout(500) }
  }
  await p.locator("table tbody tr, [data-prueba^='fila-activo']").first().waitFor({ timeout: 120000 })
  const lista = Date.now() - t0
  await p.waitForLoadState("networkidle", { timeout: 120000 }).catch(() => {})
  const quieta = Date.now() - t0
  let direcciones = null
  for (let i = 0; i < 120; i += 1) {
    const pendientes = await p.locator("text=Buscando dirección").count()
    if (!pendientes) { direcciones = Date.now() - t0; break }
    await p.waitForTimeout(500)
  }
  if (process.env.DEPURAR) {
    const t00 = lookups[0]?.t || 0
    for (const l of lookups) console.log(`  lookup +${l.t - t00} ms: pedidas ${l.pedidas}, devueltas ${l.devueltas} ${JSON.stringify(l.muestra)} -> ${JSON.stringify(l.claves)}`)
    const quedan = await p.locator("text=Buscando dirección").evaluateAll((xs) => xs.slice(0, 5).map((x) => (x.closest("tr,article,div")?.innerText || "").replace(/\s+/g, " ").slice(0, 120)))
    console.log(`  siguen buscando: ${JSON.stringify(quedan)}`)
  }
  const hosts = {}
  for (const q of peticiones) {
    const h = new URL(q.url).host
    hosts[h] = (hosts[h] || 0) + 1
  }
  const externos = Object.fromEntries(Object.entries(hosts).filter(([h]) => !h.endsWith("sinergychile.cl")))
  const geocode = peticiones.filter((q) => /nominatim|geocode|reverse/i.test(q.url)).map((q) => new URL(q.url).host + new URL(q.url).pathname)
  await ctx.close()
  return { lista, quieta, direcciones, peticiones: peticiones.length,
    kb: Math.round(peticiones.reduce((t, q) => t + q.bytes, 0) / 1024), externos,
    direccionesPor: [...new Set(geocode)] }
}

const r = []
for (let i = 0; i < CORRIDAS; i += 1) {
  const x = await una()
  r.push(x)
  console.log(`corrida ${i + 1}: lista ${x.lista} ms · quieta ${x.quieta} ms · direcciones ${x.direcciones ?? "no terminaron"} ms · ${x.peticiones} peticiones · ${x.kb} KB · externos ${JSON.stringify(x.externos)} · direcciones por ${JSON.stringify(x.direccionesPor)}`)
}
const med = (k) => { const v = r.map((x) => x[k]).filter((v) => v != null).sort((a, b) => a - b); return v[Math.floor(v.length / 2)] }
console.log(`MEDIANA: lista ${med("lista")} ms · quieta ${med("quieta")} ms · direcciones ${med("direcciones")} ms`)
await nav.close()
