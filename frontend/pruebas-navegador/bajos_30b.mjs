/*
 * ERRORES DE PRIORIDAD BAJA DEL 30-12-2026 (segunda tanda), en los cinco tamaños:
 *   tags-5   Etiquetas con UNA sola busqueda (etiqueta, patente o IMEI)
 *   limits-1 lo guardado y la plataforma junto al campo; limits-3 sin la caja
 *            de resumen; limits-2 la barra con cada gravedad nombrada
 *   map-1    el mapa sin el contador «Alertas»
 *   audit-2  Auditoria sin el filtro «Estado» y con «Hora» que ordena
 *
 *     SPEC=bajos_30b.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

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
  await ctx.route("**/api/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(r.request().url(), r.request().postData())) }))
  const ir = async (ruta) => { const g = () => p.goto(`${BASE}/app/company-001/${ruta}`, { waitUntil: "networkidle" }); await g().catch(g); await p.waitForTimeout(1500) }
  const desborde = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  const hecho = []
  try {
    // ── Etiquetas ──
    await ir("configuracion/etiquetas")
    const buscadores = await p.locator('.tags-page input[type="search"], input[aria-label="Buscar etiqueta o activo"], input[aria-label="Buscar etiquetas"]').filter({ visible: true }).count()
    const etiquetas = p.locator('input[aria-label="Buscar etiqueta o activo"]')
    if (await p.locator('input[aria-label="Buscar etiquetas"]').count()) falla("Etiquetas: sigue «Filtrar esta lista»")
    await etiquetas.fill("abcd-11"); await p.waitForTimeout(400)
    const dice = await p.locator('[data-prueba="etiquetas-coinciden"]').innerText()
    if (!/^1 de 2 activos coinciden/.test(dice)) falla(`Etiquetas: «abcd-11» → «${dice}»`)
    hecho.push(`Etiquetas: 1 búsqueda (${buscadores} campos visibles con la de asignados), «${dice}»`)
    // ── Límites ──
    await ir("configuracion/limites")
    await p.locator("[data-prueba='limite-tipo-truck']").click(); await p.waitForTimeout(300)
    const refs = await p.locator('[data-prueba="limite-referencias"]').innerText()
    if (!/Límite guardado/.test(refs) || !/Valor de la plataforma 90 km\/h/.test(refs)) falla(`Límites: junto al campo «${refs}»`)
    if (await p.locator(".limits-original-summary").count()) falla("Límites: sigue la caja de resumen")
    const barra = await p.locator(".limits-threshold-track").innerText()
    if (!/Leve · 90–99[\s\S]*Moderado · 100–109[\s\S]*Grave · 110\+/i.test(barra)) falla(`Límites: barra «${barra.replace(/\n/g, " / ")}»`)
    if ((await desborde()) > 1) falla(`Límites se desborda ${await desborde()} px`)
    hecho.push("Límites: referencias junto al campo, barra con gravedades")
    // ── Mapa ──
    await ir("activos")
    if (await p.locator('[data-prueba="contador-alertas"]').count()) falla("el mapa tiene el contador «Alertas»")
    hecho.push(`mapa: ${await p.locator("[data-prueba^='contador-']").count()} contadores, sin «Alertas»`)
    // ── Auditoría ──
    await ir("auditoria")
    const horas = async () => {
      const dias = await p.locator('[data-prueba="auditoria-encabezado"] ~ section button span.capitalize').allInnerTexts()
      const h = await p.locator('[data-prueba="auditoria-encabezado"] ~ section .font-mono').allInnerTexts()
      return [`${dias[0] || ""} ${h[0] || ""}`.trim(), dias.length + h.length]
    }
    const antes = await horas()
    await p.locator('[data-prueba="auditoria-orden-hora"]').click(); await p.waitForTimeout(500)
    const despues = await horas()
    if (antes[1] > 1 && antes[0] === despues[0]) falla(`Auditoría: «Hora» no cambió el orden (${antes[0]})`)
    await p.getByRole("button", { name: /^Filtros/ }).filter({ visible: true }).first().click(); await p.waitForTimeout(300)
    if (await p.getByText("Todos los estados").filter({ visible: true }).count()) falla("Auditoría: sigue el filtro «Estado»")
    if ((await desborde()) > 1) falla(`Auditoría se desborda ${await desborde()} px`)
    hecho.push(`Auditoría: ${antes[0]} → ${despues[0]} al ordenar, sin «Estado»`)
    console.log(`  ${nombre.padEnd(9)} ${hecho.join(" · ")}`)
  } catch (e) {
    await p.screenshot({ path: `/salida/bajos30b-falla-${nombre}.png` }).catch(() => {})
    falla(String(e.message).split("\n")[0])
  }
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK bajos_30b")
