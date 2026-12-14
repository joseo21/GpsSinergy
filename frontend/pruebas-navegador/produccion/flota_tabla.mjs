/*
 * LA TABLA DE FLOTA EN PRODUCCION (14-12-2026), de solo lectura: el
 * redimensionado de columnas, buscar varios activos y «Ver todos los
 * activos». Anota lo que pasa; con EXIGIR=1 exige la regla.
 *
 *     GUION=flota_tabla.mjs ./pruebas-navegador/produccion/verificar.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const EXIGIR = process.env.EXIGIR === "1"
const nav = await firefox.launch()
const fallas = []
const linea = (t) => console.log(`  ${t}`)

const entrar = async (w, h, dpr) => {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, timezoneId: "America/Santiago" })
  await ctx.route("**/api/**", (r) => (r.request().method() !== "GET" && !/auth\/(login|refresh|logout)|geocode\/lookup$/.test(r.request().url()) ? r.abort() : r.continue()))
  const p = await ctx.newPage()
  await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" })
  await p.fill("input[autocomplete='username']", process.env.VERIFICADOR_USUARIO)
  await p.fill("input[autocomplete='current-password']", process.env.VERIFICADOR_CLAVE)
  await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }), p.click("button[type='submit']")])
  await p.waitForLoadState("networkidle").catch(() => {})
  for (let i = 0; i < 3; i += 1) { try { await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle", timeout: 60000 }); break } catch { await p.waitForTimeout(1500) } }
  await p.waitForTimeout(3500)
  return { ctx, p }
}
const anchos = (p) => p.evaluate(() => [...document.querySelectorAll("main thead th")].map((th) => Math.round(th.getBoundingClientRect().width)))
const orden = (p) => p.evaluate(() => [...document.querySelectorAll("main thead th button span:last-child")].map((s) => s.textContent.trim()).join(""))
const seleccionTexto = (p) => p.evaluate(() => String(window.getSelection() || "").trim().slice(0, 40))
const contador = async (p, f) => Number((await p.locator(`[data-prueba="contador-${f}"]`).first().textContent().catch(() => "")).match(/\d+/)?.[0])
const totalTabla = async (p) => (await p.locator('[data-prueba="pie-tabla-flota"]').first().innerText().catch(() => "")).replace(/\s+/g, " ")

// ── a) REDIMENSIONAR ──
for (const [nombre, w, h, dpr] of [["1440", 1440, 900, 1], ["zoom125", 1229, 691, 1.25], ["zoom150", 1024, 576, 1.5]]) {
  const { ctx, p } = await entrar(w, h, dpr)
  const asas = p.locator("main thead th span.cursor-col-resize")
  const n = await asas.count()
  const antes = await anchos(p)
  const ordenAntes = await orden(p)
  const asa = asas.nth(1)
  const b = await asa.boundingBox()
  // Agrandar despacio, achicar rapido mas alla del minimo, y SOLTAR FUERA de la ventana.
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await p.mouse.down()
  for (let i = 1; i <= 10; i += 1) await p.mouse.move(b.x + i * 8, b.y + 5)
  await p.mouse.move(b.x - 400, b.y + 5, { steps: 2 })
  await p.mouse.move(w + 300, h + 300)
  await p.mouse.up()
  const tras = await anchos(p)
  // Despues de soltar: mover el mouse SIN boton. Si la columna sigue cambiando, quedo pegado.
  await p.mouse.move(b.x + 200, b.y + 5, { steps: 5 })
  await p.waitForTimeout(300)
  const despues = await anchos(p)
  const pegado = JSON.stringify(despues) !== JSON.stringify(tras)
  const ordenDespues = await orden(p)
  const texto = await seleccionTexto(p)
  // Con la tabla desplazada a la derecha.
  await p.evaluate(() => { const c = document.querySelector("main thead")?.closest("[class*=overflow]"); if (c) c.scrollLeft = 400 })
  const asa2 = asas.nth(Math.min(3, n - 1))
  const b2 = await asa2.boundingBox()
  let desplazada = "sin asa visible"
  if (b2) {
    const a0 = await anchos(p)
    await p.mouse.move(b2.x + 1, b2.y + 5); await p.mouse.down(); await p.mouse.move(b2.x + 60, b2.y + 5, { steps: 4 }); await p.mouse.up()
    const a1 = await anchos(p)
    desplazada = `columna ${a0[Math.min(3, n - 1)]} -> ${a1[Math.min(3, n - 1)]} px`
  }
  linea(`a) ${nombre}: ${n} asas · col 2: ${antes[1]} -> ${tras[1]} px (minimo) · mouse pegado tras soltar fuera: ${pegado ? `SI (${tras[1]} -> ${despues[1]})` : "no"} · ordeno sin querer: ${ordenAntes !== ordenDespues ? "SI" : "no"} · texto seleccionado: «${texto}» · desplazada: ${desplazada}`)
  if (EXIGIR && (pegado || ordenAntes !== ordenDespues || texto)) fallas.push(`a) ${nombre}: pegado ${pegado}, ordeno ${ordenAntes !== ordenDespues}, texto «${texto}»`)
  await ctx.close()
}

// ── b) BUSCAR DOS ACTIVOS ──
{
  const { ctx, p } = await entrar(1440, 900, 1)
  const buscador = p.locator("main input[placeholder*='Buscar activo']").first()
  const casos = [["espacio", "HWFY29 BYGY90"], ["coma", "HWFY29, BYGY90"], ["una", "HWFY29"], ["otra", "BYGY90"]]
  for (const [como, texto] of casos) {
    await buscador.fill(texto)
    await p.waitForTimeout(900)
    const filas = await p.evaluate(() => [...document.querySelectorAll("main tbody tr[data-activo-id]")].map((tr) => (tr.innerText.match(/[A-Z]{4}\d{2}/) || [""])[0]))
    const online = await contador(p, "online"), offline = await contador(p, "offline"), nunca = await contador(p, "nunca")
    linea(`b) ${como.padEnd(8)} «${texto}»: tabla ${filas.length} filas [${filas.slice(0, 4).join(",")}] · pie «${await totalTabla(p)}» · contadores en linea ${online}, offline ${offline}, nunca ${nunca} (suman ${online + offline + nunca})`)
    if (EXIGIR && /HWFY29.*BYGY90/.test(texto) && !(filas.includes("HWFY29") && filas.includes("BYGY90") && filas.length === 2)) fallas.push(`b) ${como}: la tabla muestra ${filas.join(",")}`)
    if (EXIGIR && /HWFY29.*BYGY90/.test(texto) && online + offline + nunca !== filas.length) fallas.push(`b) ${como}: los contadores suman ${online + offline + nunca} y la tabla tiene ${filas.length}`)
  }
  await buscador.fill("")
  await p.waitForTimeout(900)
  linea(`b) limpiar: pie «${await totalTabla(p)}»`)
  await ctx.close()
}

// ── c) «VER TODOS LOS ACTIVOS» ──
{
  const { ctx, p } = await entrar(1440, 900, 1)
  const buscador = p.locator("main input[placeholder*='Buscar activo']").first()
  await buscador.fill("HWFY29")
  await p.waitForTimeout(900)
  await p.locator('[data-prueba="contador-offline"]').first().click().catch(() => {})
  await p.waitForTimeout(600)
  const antes = await totalTabla(p)
  const ver = p.getByRole("button", { name: /Ver todos los activos/ }).first()
  const hay = await ver.count()
  if (hay) await ver.click()
  await p.waitForTimeout(1500)
  const despues = await totalTabla(p)
  const texto = await buscador.inputValue()
  const seleccionada = await p.evaluate(() => [...document.querySelectorAll("tr[data-activo-id]")].some((tr) => /fff7ed/.test(tr.className)))
  linea(`c) Flota: buscando «HWFY29» + filtro Offline: «${antes}» -> Ver todos: «${despues}» · buscador «${texto}» · fila seleccionada ${seleccionada}`)
  if (EXIGIR && (texto || !/de \d+ activos/.test(despues) || /^1–1 /.test(despues))) fallas.push(`c) no mostro la flota completa: «${despues}», buscador «${texto}»`)
  await ctx.close()
}
await nav.close()
if (EXIGIR) assert.deepEqual(fallas, [], "la tabla de Flota")
