/*
 * LAS GEOCERCAS DEL INFORME, COMO LOS VEHICULOS (28-12-2026, pendiente
 * asset-reports-6), en cinco tamaños, con 30 geocercas y 2 grupos:
 *
 *   EJECUTAR   tabla con buscador, filtro por grupo, la casilla del encabezado
 *              marca las visibles y el contador dice «N de M seleccionadas»;
 *              lo elegido viaja a la estimacion
 *   PROGRAMAR  la misma tabla, y los grupos se eligen COMO GRUPO (fichas): se
 *              guardan en `parametros.grupos`
 *
 *     SPEC=geocercas_informe.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
const GEOCERCAS = Array.from({ length: 30 }, (_, k) => ({
  id: String(100 + k), nombre: k < 12 ? `Bodega ${k + 1}` : `Cliente ${k - 11}`, tipo: k % 7 === 0 ? "route" : "circle",
  activa: true, grupos: k < 12 ? ["1"] : k < 20 ? ["2"] : [],
}))
const GRUPOS = [{ id: "1", nombre: "Bodegas", cuantas: 12 }, { id: "2", nombre: "Clientes norte", cuantas: 8 }]
const nav = await firefox.launch()
const fallas = []
for (const [nombre, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${nombre}: ${t}`)
  const movil = w < 768
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  const estimaciones = []
  const guardadas = []
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request()
    const u = new URL(q.url())
    if (/visitas-geocercas\/opciones/.test(u.pathname)) {
      const base = para(q.url(), q.postData())
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ...base, geocercas: GEOCERCAS, grupos: GRUPOS }) })
    }
    if (/visitas-geocercas\/estimacion/.test(u.pathname)) estimaciones.push(u.searchParams.get("geocercas") || "")
    if (/report-schedules|programaciones/.test(u.pathname) && q.method() !== "GET") guardadas.push(JSON.parse(q.postData() || "{}"))
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(q.url(), q.postData())) })
  })
  const irALaBiblioteca = async () => {
    const go = () => p.goto(`${BASE}/app/company-001/informes`, { waitUntil: "networkidle" })
    await go().catch(go)
    await p.waitForTimeout(1200)
  }
  const abrir = async (boton) => {
    await irALaBiblioteca()
    await p.locator("article").filter({ has: p.getByText("Visitas a geocercas", { exact: true }) })
      .getByRole("button", { name: boton }).first().click()
    await p.waitForTimeout(1200)
  }
  try {
    // ── EJECUTAR ──
    await abrir("Ejecutar")
    if (movil) { await p.locator('[data-prueba="mas-filtros"]').click(); await p.waitForTimeout(300) }
    const zona = p.locator('[data-prueba="elegir-geocercas"]').filter({ visible: true }).first()
    await zona.scrollIntoViewIfNeeded()
    const contador = () => zona.locator('[data-prueba="contador-geocercas"]').innerText()
    const filas = () => zona.locator('[data-prueba="fila-geocerca"]').count()
    const alInicio = await contador()
    const total = await filas()
    await zona.locator('[data-prueba="buscar-geocerca"]').fill("Cliente")
    await p.waitForTimeout(200)
    const conBusqueda = await filas()
    await zona.locator('[data-prueba="buscar-geocerca"]').fill("")
    await zona.locator('[data-prueba="grupo-geocercas"]').selectOption("1")
    await p.waitForTimeout(200)
    const delGrupo = await filas()
    await zona.locator('[data-prueba="casilla-todas-geocercas"]').check()
    await p.waitForTimeout(800)
    const trasMarcar = await contador()
    if (!/Ninguna elegida: entran todas \(30\)/.test(alInicio)) falla(`al abrir: «${alInicio}»`)
    if (total !== 30 || conBusqueda !== 18 || delGrupo !== 12) falla(`filas: todas ${total}, «Cliente» ${conBusqueda}, grupo Bodegas ${delGrupo}`)
    if (!/^12 de 30 seleccionadas/.test(trasMarcar)) falla(`marcar las del grupo: «${trasMarcar}»`)
    await p.waitForTimeout(1200)
    const ultima = estimaciones.at(-1) || ""
    if (ultima.split(",").filter(Boolean).length !== 12) falla(`la estimación no lleva las 12: «${ultima}»`)
    // Ningun encabezado de la tabla queda cortado: las columnas se acomodan a SU caja.
    const cortados = await zona.evaluate((z) => { const caja = z.querySelector('[data-prueba="tabla-geocercas"]').getBoundingClientRect(); return [...z.querySelectorAll("th")].filter((t) => t.offsetParent && t.getBoundingClientRect().right > caja.right + 1).map((t) => t.innerText) })
    if (cortados.length) falla(`encabezados cortados: ${cortados.join(", ")}`)
    const fuera = await zona.evaluate((z) => [...z.querySelectorAll("input, select")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1) }).length)
    if (fuera) falla(`${fuera} controles fuera de la pantalla`)
    await p.screenshot({ path: `/salida/geocercas-ejecutar-${nombre}.png` })
    console.log(`  ${nombre.padEnd(9)} Ejecutar: «${alInicio}» · «Cliente» ${conBusqueda} · Bodegas ${delGrupo} · «${trasMarcar}» · estimación con ${ultima.split(",").filter(Boolean).length}`)
    // ── PROGRAMAR ──
    await abrir("Programar")
    if (movil) { await p.locator('[data-prueba="mas-filtros"]').filter({ visible: true }).first().click(); await p.waitForTimeout(300) }
    const zonaP = p.locator('[data-prueba="programacion-geocercas"]').filter({ visible: true }).first()
    await zonaP.scrollIntoViewIfNeeded()
    const fichas = await zonaP.locator('[data-prueba="grupos-a-elegir"] label').count()
    await zonaP.locator('[data-prueba="grupo-2"]').check()
    await zonaP.locator('[data-prueba="geocerca-125"]').check()
    await p.waitForTimeout(300)
    const dice = await zonaP.locator('[data-prueba="contador-geocercas"]').innerText()
    if (fichas !== 2 || !/1 de 30 seleccionadas · y 1 grupo/.test(dice)) falla(`Programar: ${fichas} grupos para elegir · «${dice}»`)
    await p.screenshot({ path: `/salida/geocercas-programar-${nombre}.png` })
    console.log(`  ${nombre.padEnd(9)} Programar: ${fichas} grupos para elegir · «${dice}»`)
  } catch (e) { falla(String(e.message).split("\n")[0]) }
  if (errores.length) falla(errores.join(" | "))
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK geocercas_informe")
