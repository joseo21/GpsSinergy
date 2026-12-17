/*
 * «ERROR AL CREAR UN INFORME NUEVO Y AL IR A EVENTOS» (pendiente de
 * Sebastián, 15-12-2026), de solo lectura: abre la biblioteca, «Nuevo» (si el
 * usuario lo ve) recorriendo sus pasos sin guardar, y ejecuta «Eventos de
 * reglas» en las dos versiones. Anota cada error de consola, de página y de
 * red con su causa.
 *
 *     GUION=informe_nuevo_eventos.mjs ./pruebas-navegador/produccion/verificar.sh
 */
import { firefox } from "playwright"

const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
await ctx.route("**/api/**", (r) => (r.request().method() !== "GET" && !/auth\/(login|refresh|logout)|geocode\/lookup$/.test(r.request().url()) ? r.abort() : r.continue()))
const p = await ctx.newPage()
const hallazgos = []
p.on("pageerror", (e) => hallazgos.push(`PAGINA ${String(e.stack || e).split("\n").slice(0, 3).join(" | ")}`))
p.on("console", (m) => { if (m.type() === "error") hallazgos.push(`CONSOLA ${m.text().slice(0, 400)}`) })
p.on("response", (r) => { if (r.status() >= 400 && r.url().includes("/api/")) hallazgos.push(`RED ${r.status()} ${r.request().method()} ${r.url().replace(BASE, "")}`) })
await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" })
await p.fill("input[autocomplete='username']", process.env.VERIFICADOR_USUARIO)
await p.fill("input[autocomplete='current-password']", process.env.VERIFICADOR_CLAVE)
await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }), p.click("button[type='submit']")])
await p.waitForLoadState("networkidle").catch(() => {})
const ir = async () => { for (let i = 0; i < 3; i += 1) { try { await p.goto(`${BASE}/app/company-001/informes`, { waitUntil: "networkidle", timeout: 60000 }); return } catch { await p.waitForTimeout(1500) } } }
await ir()
await p.waitForTimeout(1500)
console.log("botones:", JSON.stringify([...new Set((await p.locator("main button").allInnerTexts()).map((b) => b.replace(/\s+/g, " ").trim()).filter(Boolean))].slice(0, 20)))
const nuevo = p.getByRole("button", { name: /^Nuevo/ }).filter({ visible: true })
if (await nuevo.count()) {
  await nuevo.first().click(); await p.waitForTimeout(1500)
  console.log("Nuevo abre:", (await p.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 300))
  for (const paso of ["Datos", "Eventos", "Comportamiento", "Visualización", "Visualizacion", "Exportación"]) {
    const b = p.getByRole("button", { name: paso, exact: true }).filter({ visible: true })
    if (await b.count()) { await b.first().click().catch((e) => hallazgos.push(`CLIC ${paso}: ${e.message.split("\n")[0]}`)); await p.waitForTimeout(1000); console.log("paso", paso) }
  }
  await p.keyboard.press("Escape")
} else console.log("«Nuevo» no se muestra a este usuario")
for (const nombre of ["Eventos de reglas", "Eventos de reglas — informe profesional"]) {
  await ir(); await p.waitForTimeout(1000)
  const tarjeta = p.locator("article, div").filter({ has: p.getByText(nombre, { exact: true }) }).filter({ has: p.getByRole("button", { name: "Ejecutar" }) }).last()
  await tarjeta.getByRole("button", { name: "Ejecutar" }).click()
  await p.waitForTimeout(3000)
  const gen = p.getByRole("button", { name: /^Generar/ }).filter({ visible: true })
  if (await gen.count() && await gen.first().isEnabled()) { await gen.first().click(); await p.waitForTimeout(8000) }
  console.log(nombre, "→", (await p.locator("[role=dialog], dialog[open]").first().innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 300))
  await p.keyboard.press("Escape")
}
console.log("HALLAZGOS:\n" + (hallazgos.join("\n") || "ninguno"))
await nav.close()
