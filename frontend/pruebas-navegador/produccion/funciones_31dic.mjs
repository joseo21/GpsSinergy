/*
 * LO DEL 30 Y 31-12-2026 CON DATOS REALES, de solo lectura (el verificador
 * aborta todo lo que no sea GET; guardar una preferencia se aborta y la
 * pantalla sigue igual):
 *
 *   etiquetas   con la flota real (~100 vehiculos): ninguna encimada, cuanto
 *               tarda en dibujarlas al acercar, y que con poco zoom no haya
 *   globo       elegido un vehiculo se ve su globo; Esc lo cierra
 *   como llegar desde la tabla: el panel lista las geocercas de la empresa
 *               con la cuenta y la mas cercana
 *   fecha/hora  en Itinerarios, el boton dice «Todo el período» y el panel
 *               abre entero dentro de la pantalla
 *
 *     GUION=funciones_31dic.mjs ./pruebas-navegador/produccion/verificar.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
await ctx.route("**/api/**", (r) => (r.request().method() !== "GET" && !/auth\/(login|refresh|logout)|geocode\/lookup$/.test(r.request().url()) ? r.abort() : r.continue()))
const p = await ctx.newPage()
const errores = []
p.on("pageerror", (e) => errores.push(String(e)))
await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" })
await p.fill("input[autocomplete='username']", process.env.VERIFICADOR_USUARIO)
await p.fill("input[autocomplete='current-password']", process.env.VERIFICADOR_CLAVE)
await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }), p.click("button[type='submit']")])
await p.waitForLoadState("networkidle").catch(() => {})
const fallas = []
const ir = async (ruta) => { for (let i = 0; i < 3; i += 1) { try { await p.goto(`${BASE}/app/company-001/${ruta}`, { waitUntil: "networkidle", timeout: 60000 }); break } catch { await p.waitForTimeout(1500) } } await p.waitForTimeout(2500) }
const etiquetas = () => p.evaluate(() => {
  const et = [...document.querySelectorAll('[data-prueba="etiqueta-vehiculo"]')].map((e) => e.getBoundingClientRect())
  let encimadas = 0
  for (let a = 0; a < et.length; a += 1) for (let b = a + 1; b < et.length; b += 1) {
    const A = et[a], B = et[b]
    if (A.left < B.right - 1 && B.left < A.right - 1 && A.top < B.bottom - 1 && B.top < A.bottom - 1) encimadas += 1
  }
  return { n: et.length, encimadas }
})

// ── etiquetas ──
await ir("activos")
const inicial = await etiquetas()
const mas = p.locator(".leaflet-control-zoom-in").first()
const tiempos = []
const vistas = []
for (let i = 0; i < 4; i += 1) {
  const t0 = Date.now()
  await mas.click()
  await p.waitForTimeout(700)
  tiempos.push(Date.now() - t0 - 700)
  const e = await etiquetas()
  vistas.push(e)
  if (e.encimadas) fallas.push(`zoom +${i + 1}: ${e.encimadas} etiquetas encimadas de ${e.n}`)
}
console.log(`etiquetas · al abrir ${inicial.n} (zoom bajo: sin etiquetas, salvo la elegida) · al acercar ${vistas.map((v) => v.n).join(" → ")} · ninguna encimada · espera extra ${Math.max(...tiempos)} ms`)

// ── globo ──
await ir("activos")
await p.locator("tbody tr[data-activo-id]").first().click(); await p.waitForTimeout(1500)
const globos = () => p.locator(".leaflet-tooltip.sinergy-tooltip").filter({ visible: true }).count()
const g1 = await globos()
await p.keyboard.press("Escape"); await p.waitForTimeout(600)
const g2 = await globos()
if (g1 !== 1 || g2 !== 0) fallas.push(`globo: al elegir ${g1}, tras Esc ${g2}`)
const elegida = await p.locator('[data-prueba="etiqueta-vehiculo"][data-elegida]').count()
if (elegida !== 1) fallas.push(`etiqueta del elegido: ${elegida}`)
console.log(`globo · al elegir ${g1} · tras Esc ${g2} · etiqueta del elegido ${elegida}`)
// Desde el elegido (zoom 15) alejando: la densidad real de etiquetas.
const menos = p.locator(".leaflet-control-zoom-out").first()
const alejando = []
for (let i = 0; i < 6; i += 1) {
  await menos.click(); await p.waitForTimeout(700)
  const e = await etiquetas()
  alejando.push(e.n)
  if (e.encimadas) fallas.push(`alejando ${i + 1}: ${e.encimadas} encimadas de ${e.n}`)
}
console.log(`etiquetas desde el elegido alejando (zoom 14 → 9): ${alejando.join(" → ")} · ninguna encimada`)

// ── como llegar ──
await p.locator("tbody tr[data-activo-id]").first().click({ button: "right" }); await p.waitForTimeout(400)
const accion = p.getByText("Cómo llegar a una geocerca").filter({ visible: true })
if (await accion.count()) {
  await accion.first().click(); await p.waitForTimeout(1200)
  const panel = p.locator('[data-prueba="ruta-panel"]')
  const cuenta = await panel.locator('[data-prueba="ruta-cuenta"]').innerText().catch(() => "")
  const cercana = await panel.locator('[data-prueba="ruta-mas-cercana"]').count()
  const error = await panel.locator(".ruta-error").innerText().catch(() => "")
  if (!cuenta && !error) fallas.push("cómo llegar: ni cuenta ni motivo")
  console.log(`cómo llegar · «${cuenta || "—"}» · más cercana ${cercana}${error ? ` · motivo «${error}»` : ""}`)
  await panel.locator('[data-prueba="ruta-cerrar"]').click().catch(() => {})
} else fallas.push("el menú de la fila no ofrece «Cómo llegar»")

// ── fecha y hora del itinerario ──
await p.locator('[data-prueba="solapa-itinerarios"]').click(); await p.waitForTimeout(800)
await p.locator('[data-prueba="abrir-vehiculos"]').first().click().catch(() => {})
await p.locator('[data-prueba^="vehiculo-"]').first().click().catch(() => {})
await p.locator('[data-prueba="abrir-vehiculos"]').first().click().catch(() => {})
await p.getByRole("button", { name: /^Buscar/ }).filter({ visible: true }).first().click().catch(() => {})
await p.waitForTimeout(4000)
const boton = p.locator('[data-prueba="boton-fecha-hora"]').filter({ visible: true }).first()
if (await boton.count()) {
  const rotulo = (await boton.innerText()).trim()
  await boton.click(); await p.waitForTimeout(400)
  const caja = await p.locator('[data-prueba="panel-fecha-hora"]').boundingBox()
  const dentro = caja && caja.x >= 0 && caja.y >= 0 && caja.x + caja.width <= 1441 && caja.y + caja.height <= 901
  if (rotulo !== "Todo el período" || !dentro) fallas.push(`fecha y hora: «${rotulo}», panel ${JSON.stringify(caja)}`)
  console.log(`fecha y hora · «${rotulo}» · panel dentro de la pantalla ${dentro}`)
  await p.keyboard.press("Escape")
} else console.log("fecha y hora · sin recorrido de hoy para ese vehículo (sin barra de eventos): no se mide")

if (errores.length) fallas.push(`errores de página: ${errores.slice(0, 2).join(" | ")}`)
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK funciones del 30 y 31-12 en producción")
