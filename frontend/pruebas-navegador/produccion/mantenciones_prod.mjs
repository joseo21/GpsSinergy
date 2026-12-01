/*
 * MANTENCIONES EN PRODUCCION, de solo lectura (24-11-2026): por el menu, el
 * analisis de costos y el historial. Mismo candado que verificar.mjs: todo
 * lo que no sea GET a /api/ se aborta.
 *     GUION=mantenciones_prod.mjs ./pruebas-navegador/produccion/verificar.sh
 */
import { firefox } from "playwright"
const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const PERMITIDAS = /\/api\/auth\/(login|refresh|logout)|\/api\/geocode\/lookup$/
const bloqueadas = []
const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
await ctx.route("**/api/**", (r) => {
  const q = r.request()
  if (q.method() !== "GET" && !PERMITIDAS.test(q.url())) { bloqueadas.push(q.method()); return r.abort() }
  return r.continue()
})
const p = await ctx.newPage()
await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" })
await p.fill("input[autocomplete='username']", process.env.VERIFICADOR_USUARIO)
await p.fill("input[autocomplete='current-password']", process.env.VERIFICADOR_CLAVE)
await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }), p.click("button[type='submit']")])
await p.waitForLoadState("networkidle").catch(() => {})
await p.locator("[data-prueba='riel-mantenciones']").first().click()
await p.waitForURL(/\/mantenciones$/, { timeout: 30000 })
await p.locator(".maintenance-navigation-bar").waitFor({ timeout: 30000 })
await p.waitForTimeout(1500)
await p.locator(".maintenance-module-nav button", { hasText: /nalisis/ }).click()
await p.waitForTimeout(2000)
const analisis = (await p.innerText("main")).replace(/\s+/g, " ")
console.log("  analisis:", (analisis.match(/Costo total registrado.{0,60}/) || [""])[0])
await p.locator(".maintenance-module-nav button", { hasText: /rdenes/ }).click()
await p.waitForTimeout(1200)
console.log("  ordenes abiertas en pantalla:", (await p.innerText("main")).replace(/\s+/g, " ").match(/Mostrando[^O]*ordenes|No hay ordenes[^.]*/)?.[0] || "?")
await p.getByRole("button", { name: /^Historial$/ }).first().click()
await p.waitForTimeout(1200)
const botones = await p.locator("[data-prueba^='exportar-historial']").evaluateAll((bs) => bs.map((b) => `${b.textContent.trim()} (${b.disabled ? "deshabilitado: " + b.title : "habilitado"})`))
console.log("  historial:", botones.join(" | "))
console.log("  ordenes en pantalla:", (await p.innerText("main")).replace(/\s+/g, " ").match(/Mostrando[^O]*ordenes|No hay ordenes[^.]*/)?.[0] || "?")
console.log("  escrituras bloqueadas:", bloqueadas.length)
await nav.close()
