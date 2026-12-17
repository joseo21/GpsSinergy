/*
 * ITINERARIOS Y RESUMEN DIARIO EN PRODUCCION (14-12-2026), de solo lectura.
 *
 *   a/c  alterna Itinerarios y «Resumen del día» cambiando fechas y vehiculo,
 *        rapido y lento, y anota que periodo y que vehiculo dice el resumen,
 *        si el selector de vehiculos queda vacio, y la distancia contra la API
 *   b    el resumen de 7, 31, 90 y 180 dias: cuanto tarda, si termina, y la
 *        distancia contra la suma de los dias de /api/informes/resumen-diario
 *   d/e  que se ve mientras carga y si dice el periodo
 *
 *     GUION=resumen_diario.mjs ./pruebas-navegador/produccion/verificar.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const EXIGIR = process.env.EXIGIR === "1"
const A = { patron: /TKVT91/, id: 190 }
const B = { patron: /VPBT59/, id: 169 }
const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: "America/Santiago" })
await ctx.route("**/api/**", (r) => (r.request().method() !== "GET" && !/auth\/(login|refresh|logout)|geocode\/lookup$/.test(r.request().url()) ? r.abort() : r.continue()))
const p = await ctx.newPage()
const linea = (t) => console.log(`  ${t}`)
const fallas = []
await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" })
await p.fill("input[autocomplete='username']", process.env.VERIFICADOR_USUARIO)
await p.fill("input[autocomplete='current-password']", process.env.VERIFICADOR_CLAVE)
await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }), p.click("button[type='submit']")])
await p.waitForLoadState("networkidle").catch(() => {})
for (let i = 0; i < 3; i += 1) { try { await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle", timeout: 60000 }); break } catch { await p.waitForTimeout(1500) } }
await p.waitForTimeout(3000)
await p.locator('[data-prueba="solapa-itinerarios"]').click()
await p.waitForTimeout(1200)

const dia = (n) => new Date(Date.now() - n * 864e5).toLocaleDateString("sv-SE", { timeZone: "America/Santiago" })
const elegir = async (v) => {
  await p.locator('[data-prueba="abrir-vehiculos"]').click()
  await p.waitForTimeout(400)
  await p.getByRole("button", { name: "Quitar", exact: true }).click()
  await p.locator('[data-prueba^="vehiculo-"]').filter({ hasText: v.patron }).first().click()
  await p.locator('[data-prueba="abrir-vehiculos"]').click()
}
const fechas = async (desde, hasta) => {
  if (!(await p.locator('input[data-campo-fecha]').first().isVisible().catch(() => false))) await p.getByRole("button", { name: "Fecha", exact: true }).click()
  await p.locator('input[data-campo-fecha]').nth(0).fill(desde)
  await p.locator('input[data-campo-fecha]').nth(1).fill(hasta)
}
const vista = (nombre) => p.getByRole("button", { name: nombre === "resumen" ? /Resumen del d/ : /^Itinerarios/ }).first().click()
const leerResumen = () => p.evaluate(() => {
  const titulo = document.querySelector('[data-prueba="resumen-titulo"]')
  const h = titulo?.closest("header") || [...document.querySelectorAll("main header")].find((x) => /Resumen diario/i.test(x.innerText || ""))
  const s = h?.parentElement
  if (!s) return null
  const metricas = Object.fromEntries([...s.querySelectorAll("article")].slice(0, 4).map((a) => {
    const t = a.innerText.split("\n").map((x) => x.trim()).filter(Boolean); return [t[0].toLowerCase(), t[1]]
  }))
  return { cabecera: (titulo?.textContent || h.innerText).replace(/\s+/g, " ").trim().slice(0, 120), metricas,
    filas: s.querySelectorAll("tbody tr").length, cargando: s.querySelectorAll('[data-prueba="resumen-cargando"]').length }
})
const api = async (v, desde, hasta) => {
  const t0 = Date.now()
  const r = await p.request.get(`${BASE}/api/informes/resumen-diario?desde=${desde}&hasta=${hasta}&empresa=company-001&equipos=${v.id}`)
  const j = await r.json().catch(() => ({}))
  const dias = (j.dias || []).filter((d) => d.device_id === v.id)
  return { ms: Date.now() - t0, status: r.status(), km: dias.reduce((t, d) => t + Number(d.km_gps || 0), 0), dias: dias.length }
}
const kmDe = (t) => Number(String(t || "").replace(/[^\d,]/g, "").replace(",", ".")) || 0

// ── b) PERIODOS LARGOS ──
await elegir(A)
for (const n of process.env.SOLO === "ac" ? [] : [7, 31, 90, 180]) {
  await vista("itinerarios")
  await fechas(dia(n), dia(1))
  await p.getByRole("button", { name: /^Buscar/ }).first().click().catch(() => {})
  const t0 = Date.now()
  await vista("resumen")
  // d/e: lo que se ve apenas se pide.
  await p.waitForTimeout(300)
  const alPedir = await leerResumen()
  let r = null
  while (Date.now() - t0 < 120000) {
    r = await leerResumen()
    if (r?.filas && !r.cargando && !(await p.locator('[data-prueba="kpi-cargando"]').count())) break
    await p.waitForTimeout(500)
  }
  const ms = Date.now() - t0
  const a = await api(A, dia(n), dia(1))
  linea(`b) ${String(n).padStart(3)} dias: pantalla ${ms} ms · ${r?.filas} filas · distancia ${r?.metricas?.["distancia total"]} · cabecera «${r?.cabecera}»`)
  linea(`   API ${a.status} en ${a.ms} ms: ${a.dias} dias, ${a.km.toFixed(1)} km · al pedir: indicador ${alPedir?.cargando ? "si" : "no"}, distancia «${alPedir?.metricas?.["distancia total"]}»`)
  if (EXIGIR && !/^Resumen del \d\d-\d\d-\d{4} al \d\d-\d\d-\d{4} · TKVT91-404 - PUERTA$/.test(r?.cabecera || "")) fallas.push(`d) ${n} dias: el titulo dice «${r?.cabecera}»`)
  if (EXIGIR && n <= 31 && ms > 5000) fallas.push(`b) ${n} dias: ${ms} ms`)
  if (EXIGIR && Math.abs(kmDe(r?.metricas?.["distancia total"]) - a.km) > Math.max(1, a.km * 0.01)) fallas.push(`b) ${n} dias: pantalla ${r?.metricas?.["distancia total"]} y API ${a.km.toFixed(1)} km`)
}

// ── a/c) ALTERNAR ──
const pasos = [
  ["A, ayer", A, 1, 1], ["B, ayer", B, 1, 1], ["B, 7 dias", B, 7, 1], ["A, 3 dias", A, 3, 1],
]
for (const [nombre, v, d1, d2] of pasos) {
  try {
  await vista("itinerarios")
  await elegir(v)
  await fechas(dia(d1), dia(d2))
  await p.getByRole("button", { name: /^Buscar/ }).first().click().catch(() => {})
  await p.waitForTimeout(300)
  await vista("resumen")
  await p.waitForTimeout(300)
  await vista("itinerarios")
  await vista("resumen")
  await p.waitForTimeout(6000)
  const r = await leerResumen()
  const a = await api(v, dia(d1), dia(d2))
  const lista = await p.locator('[data-prueba="abrir-vehiculos"]').innerText().catch(() => "")
  linea(`a/c) ${nombre.padEnd(10)}: cabecera «${r?.cabecera}» · distancia ${r?.metricas?.["distancia total"]} · API ${a.km.toFixed(1)} km · selector «${lista.replace(/\s+/g, " ").slice(0, 40)}»`)
  if (EXIGIR && !v.patron.test(r?.cabecera || "")) fallas.push(`a/c) ${nombre}: el resumen dice «${r?.cabecera}»`)
  } catch (e) {
    linea(`a/c) ${nombre}: SE TRABO: ${String(e.message).split("\n").slice(0, 3).join(" | ")}`)
    fallas.push(`a/c) ${nombre}: se trabo`)
    await p.keyboard.press("Escape").catch(() => {})
  }
}
await nav.close()
if (EXIGIR) assert.deepEqual(fallas, [], "el resumen diario")
