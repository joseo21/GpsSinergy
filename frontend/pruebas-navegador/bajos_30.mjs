/*
 * ERRORES DE PRIORIDAD BAJA DEL 30-12-2026, en los cinco tamaños:
 *   companies-4  «Nueva empresa» sin «Estado operativo» (se crea activa); editar lo conserva
 *   companies-3  la tabla de Empresas se ordena desde el encabezado
 *   users-4      el detalle de un usuario sin la solapa «Auditoría»
 *   users-6      «Ver detalles» en vez de «⋮»
 *   advanced-3   «De fábrica: …» junto a cada parametro, tambien el vigente
 *   asset-reports-9  los botones muestran la manito
 *
 *     SPEC=bajos_30.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { CATALOGO_ADMINISTRACION, EMPRESAS, USUARIOS, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
const nav = await firefox.launch()
const fallas = []
for (const [nombre, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${nombre}: ${t}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request(); const u = new URL(q.url())
    const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
    if (u.pathname === "/api/companies") return json(EMPRESAS)
    if (u.pathname === "/api/users") return json(USUARIOS)
    if (u.pathname === "/api/catalog") return json(CATALOGO_ADMINISTRACION)
    return json(para(q.url(), q.postData()))
  })
  const ir = async (ruta) => { const g = () => p.goto(`${BASE}/app/company-001/${ruta}`, { waitUntil: "networkidle" }); await g().catch(g); await p.waitForTimeout(1500) }
  const hecho = []
  try {
    // ── Empresas ──
    await ir("empresas")
    const vista = p.getByRole("button", { name: /Tabla|Lista/ }).filter({ visible: true }).first()
    if (await vista.count()) await vista.click().catch(() => {})
    const ordenNombre = p.locator('[data-prueba="empresas-orden-name"]').filter({ visible: true })
    if (await ordenNombre.count()) {
      const filas = async () => (await p.locator("table tbody tr td:first-child").allInnerTexts()).map((t) => t.split("\n")[0].trim())
      const antes = await filas()
      await ordenNombre.click(); await p.waitForTimeout(300)
      const despues = await filas()
      if (JSON.stringify(antes) === JSON.stringify(despues) && antes.length > 1) falla("Empresas: el encabezado no cambió el orden")
      if (await p.getByText("Ordenar por").filter({ visible: true }).count()) falla("Empresas: sigue «Ordenar por» en la tabla")
      hecho.push("Empresas ordena por encabezado")
    } else hecho.push("Empresas en tarjetas (sin encabezado)")
    await p.getByRole("button", { name: /Nueva empresa/ }).filter({ visible: true }).first().click(); await p.waitForTimeout(500)
    if (await p.locator('[data-prueba="empresa-estado"]').count()) falla("Nueva empresa pide «Estado operativo»")
    hecho.push("Nueva empresa sin Estado")
    await p.keyboard.press("Escape")
    // ── Usuarios ──
    await ir("usuarios")
    const ver = p.locator('[data-prueba="usuario-ver-detalles"], button:has-text("Ver detalles")').filter({ visible: true })
    if (!(await ver.count())) falla("Usuarios: no está «Ver detalles»")
    if (await p.getByText("⋮").filter({ visible: true }).count()) falla("Usuarios: sigue el «⋮»")
    await ver.first().click(); await p.waitForTimeout(600)
    if (await p.getByRole("button", { name: "Auditoría", exact: true }).filter({ visible: true }).count()) falla("el detalle tiene la solapa «Auditoría»")
    const desborde = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (desborde > 1) falla(`Usuarios se desborda ${desborde} px`)
    hecho.push("Usuarios «Ver detalles», sin «Auditoría»")
    await p.keyboard.press("Escape")
    // ── Avanzado ──
    await ir("configuracion/avanzado")
    const fabrica = await p.locator('[data-prueba="avanzado-fabrica"]').allInnerTexts()
    if (fabrica.length < 5 || fabrica.some((t) => !/^De fábrica: /.test(t.trim()))) falla(`Avanzado: ${fabrica.length} «De fábrica»`)
    if (fabrica.some((t) => /\d\.\d/.test(t))) falla(`Avanzado: decimal con punto: ${fabrica.find((t) => /\d\.\d/.test(t))}`)
    hecho.push(`Avanzado ${fabrica.length} «De fábrica»`)
    // ── la manito ──
    const cursor = await p.locator("button:not(:disabled)").filter({ visible: true }).first().evaluate((b) => getComputedStyle(b).cursor)
    if (cursor !== "pointer") falla(`un botón tiene cursor «${cursor}»`)
    console.log(`  ${nombre.padEnd(9)} ${hecho.join(" · ")} · cursor ${cursor}`)
  } catch (e) {
    await p.screenshot({ path: `/salida/bajos-falla-${nombre}.png` }).catch(() => {})
    falla(String(e.message).split("\n")[0] + " @" + (String(e.stack).match(/bajos_30.mjs:(\d+)/) || [])[1])
  }
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK bajos_30")
