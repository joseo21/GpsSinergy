/*
 * Relevamiento de acciones visibles para el verificador (solo lectura).
 * Lista los botones y enlaces que se ven en cada pantalla. No aprieta
 * nada que escriba: todo no-GET a /api se aborta.
 */
import { firefox } from "playwright"
const BASE = "https://gps.sinergychile.cl", E = process.env.VERIFICADOR_EMPRESA || "company-001"
const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
const bloqueadas = []
await ctx.route("**/api/**", (r) => {
  const q = r.request()
  if (q.method() !== "GET" && !/\/api\/auth\/(login|refresh)/.test(q.url())) { bloqueadas.push(q.method() + " " + new URL(q.url()).pathname); return r.abort() }
  return r.continue()
})
const p = await ctx.newPage()
await p.goto(`${BASE}/login`)
await p.fill("input[autocomplete='username']", process.env.VERIFICADOR_USUARIO)
await p.fill("input[autocomplete='current-password']", process.env.VERIFICADOR_CLAVE)
await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login")), p.click("button[type='submit']")])
const visibles = () => p.evaluate(() => {
  const ve = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" }
  return [...document.querySelectorAll("main button, main a[href], main [role='button']")].filter(ve)
    .map((b) => (b.innerText || b.getAttribute("aria-label") || b.title || "").replace(/\s+/g, " ").trim() + (b.disabled ? " [deshab]" : ""))
    .filter(Boolean)
})
const listar = async (nombre) => {
  const v = [...new Set(await visibles())]
  console.log(`\n== ${nombre}\n  ` + v.join(" · "))
}
const ir = async (ruta) => { await p.goto(`${BASE}/app/${E}/${ruta}`, { waitUntil: "networkidle" }).catch(() => {}); await p.waitForTimeout(2500) }
await ir("activos"); await listar("Flota · Activos")
for (const solapa of ["Informes", "Itinerarios", "Geocercas"]) {
  await p.locator("main button", { hasText: solapa }).first().click().catch(() => {}); await p.waitForTimeout(2000); await listar(`Flota · ${solapa}`)
}
await p.locator("main button", { hasText: "Activos" }).first().click().catch(() => {}); await p.waitForTimeout(1500)
await p.locator("main tbody tr").first().click({ button: "right" }).catch(() => {}); await p.waitForTimeout(800)
console.log("\n== menu contextual de una fila\n  " + (await p.evaluate(() => [...document.querySelectorAll("[role='menu'] button, [role='menuitem'], .context-menu button")].map((b) => b.innerText.trim()).filter(Boolean).join(" · "))))
await p.keyboard.press("Escape")
await ir("informes"); await listar("Informes")
await p.locator("main button", { hasText: "Programados" }).first().click().catch(() => {}); await p.waitForTimeout(1500)
console.log("\n== Programados (modal)\n  " + (await p.evaluate(() => [...document.querySelectorAll("[role='dialog'] button, .fixed button")].filter((b) => b.getBoundingClientRect().width > 0).map((b) => (b.innerText || b.getAttribute("aria-label") || "").trim()).filter(Boolean).join(" · "))))
await ir("alertas"); await listar("Alertas")
await ir("offline"); await listar("Sin reporte")
await p.goto(`${BASE}/app/${E}/configuracion`, { waitUntil: "networkidle" }); await p.waitForTimeout(2000)
console.log(`\n== Configuracion -> ${new URL(p.url()).pathname}`); await listar("Configuracion")
console.log("\nescrituras intentadas: " + (bloqueadas.join(", ") || "ninguna"))
await nav.close()
