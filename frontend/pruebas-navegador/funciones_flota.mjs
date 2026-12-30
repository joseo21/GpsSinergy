/*
 * LAS FUNCIONES NUEVAS DE FLOTA (28-12-2026, autorizadas «c», «d», «f», «h»,
 * «i» y «j»), en cinco tamaños, con la API simulada:
 *
 *   j  «Activos en el mapa»: esconder uno lo saca del mapa (no de la tabla) y
 *      guarda la eleccion POR PERSONA en /api/me/preferences, solo al tocar
 *   h  la tabla en pantalla completa: el mapa se esconde, Esc vuelve
 *   c  copiar el IMEI desde el formulario del activo
 *   d  el filtro por hora de los eventos del itinerario
 *   i  la ruta del itinerario en KML
 *   f  Mantenciones -> Flota: «Solo vehículos con planes»
 *
 *     SPEC=funciones_flota.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { readFileSync } from "node:fs"
import { firefox } from "playwright"

import { DIA_ITINERARIO, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
  .filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const nav = await firefox.launch()
const fallas = []
for (const [nombre, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${nombre}: ${t}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, acceptDownloads: true })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  const escrituras = []
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request()
    const u = new URL(q.url())
    if (q.method() !== "GET") escrituras.push({ metodo: q.method(), ruta: u.pathname, cuerpo: q.postData() })
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(q.url(), q.postData())) })
  })
  const ir = async (ruta) => {
    const go = () => p.goto(`${BASE}/app/company-001/${ruta}`, { waitUntil: "networkidle" })
    await go().catch(go)
    await p.waitForTimeout(1800)
  }
  const visible = (sel) => p.locator(sel).filter({ visible: true }).first()

  // ── j · activos en el mapa ──
  try {
    await ir("activos")
    escrituras.length = 0
    await visible('[data-prueba="herramientas-mapa"]').scrollIntoViewIfNeeded()
    await visible('[data-prueba="herramientas-mapa"]').click()
    await visible('[data-prueba="abrir-activos-mapa"]').click()
    const panel = visible('[data-prueba="activos-en-mapa"]')
    const antes = await panel.locator('[data-prueba="contador-activos-mapa"]').innerText()
    await panel.locator('input[type="checkbox"]').first().uncheck()
    const despues = await panel.locator('[data-prueba="contador-activos-mapa"]').innerText()
    await p.waitForTimeout(1200)
    const put = escrituras.find((x) => x.metodo === "PUT" && x.ruta === "/api/me/preferences/mapa-activos.company-001")
    const valor = put && JSON.parse(put.cuerpo).value
    const [a, total] = antes.match(/\d+/g).map(Number)
    const [b] = despues.match(/\d+/g).map(Number)
    if (a !== total || b !== total - 1) falla(`mapa: «${antes}» -> «${despues}»`)
    if (!valor || valor.modo !== "ocultos" || valor.ids.length !== 1 || /asset-/.test(valor.ids[0])) falla(`mapa: guarda ${put?.cuerpo}`)
    const nombres = await panel.locator("li label span").allInnerTexts()
    if (nombres.some((n) => !n.trim() || n.trim() === "-")) falla(`mapa: activos sin nombre en la lista: ${nombres.join(" | ")}`)
    const r = await panel.boundingBox()
    if (!r || r.x < 0 || r.x + r.width > w + 1) falla(`mapa: el panel se sale (${JSON.stringify(r)})`)
    await p.screenshot({ path: `/salida/ff-mapa-${nombre}.png` })
    await panel.getByRole("button", { name: "Cerrar" }).click()
    console.log(`  ${nombre.padEnd(9)} mapa: «${antes}» -> «${despues}», guarda ${JSON.stringify(valor)}`)
  } catch (e) { falla(`mapa: ${String(e.message).split("\n")[0]}`) }

  // ── h · la tabla en pantalla completa ──
  try {
    await ir("activos")
    await visible('[data-prueba="tabla-completa"]').click()
    await p.waitForTimeout(500)
    const panel = await visible('[data-prueba="panel-de-flota"]').boundingBox()
    const mapa = await p.locator('[data-prueba="herramientas-mapa"]').isVisible()
    const desborde = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (mapa || !panel || panel.width < w * 0.9 || desborde > 1) falla(`completa: mapa ${mapa}, panel ${panel?.width} de ${w}, desborde ${desborde}`)
    await p.screenshot({ path: `/salida/ff-completa-${nombre}.png` })
    await p.keyboard.press("Escape")
    await p.waitForTimeout(500)
    if (!(await p.locator('[data-prueba="herramientas-mapa"]').isVisible())) falla("completa: Esc no vuelve el mapa")
    console.log(`  ${nombre.padEnd(9)} completa: panel ${Math.round(panel.width)} de ${w}, sin mapa; Esc lo vuelve`)
  } catch (e) { falla(`completa: ${String(e.message).split("\n")[0]}`) }

  // ── c · copiar el IMEI ──
  try {
    await ir("activos")
    await p.locator("main tbody tr, main [data-prueba^='tarjeta-activo']").filter({ visible: true }).first().click({ button: "right" })
    await p.getByRole("button", { name: /^Editar/ }).first().click()
    await p.waitForTimeout(600)
    const disp = p.getByRole("button", { name: /Dispositivo/ }).filter({ visible: true })
    if (await disp.count()) await disp.first().click()
    await visible('[data-prueba="copiar-imei"]').click()
    const aviso = await visible('[data-prueba="aviso-imei"]').innerText()
    if (!/IMEI copiado|quedó seleccionado/.test(aviso)) falla(`imei: «${aviso}»`)
    await p.screenshot({ path: `/salida/ff-imei-${nombre}.png` })
    console.log(`  ${nombre.padEnd(9)} imei: «${aviso}»`)
  } catch (e) { falla(`imei: ${String(e.message).split("\n")[0]}`) }

  // ── d, i · el itinerario: filtro por hora y KML ──
  try {
    await ir("activos")
    await visible('[data-prueba="solapa-itinerarios"]').click()
    await p.waitForTimeout(600)
    await p.getByRole("button", { name: "Fecha", exact: true }).filter({ visible: true }).first().click()
    const fechas = p.locator("input[data-campo-fecha]").filter({ visible: true })
    await fechas.nth(0).fill(DIA_ITINERARIO)
    await fechas.nth(1).fill(DIA_ITINERARIO)
    await visible('[data-prueba="abrir-vehiculos"]').click()
    await visible('[data-prueba="vehiculo-ABCD11"]').click()
    await visible('[data-prueba="abrir-vehiculos"]').click()
    await p.getByRole("button", { name: /^Buscar/ }).filter({ visible: true }).first().click()
    await p.waitForTimeout(2500)
    // LA FECHA Y HORA ES UN BOTON CON CALENDARIO desde el 30-12-2026 (be43e51b):
    // del dia «Desde» a su hora al dia «Hasta» a su hora, para todo el itinerario.
    const boton = visible('[data-prueba="boton-fecha-hora"]')
    await boton.scrollIntoViewIfNeeded()
    const gps = async () => Number(((await p.getByText(/de [\d.]+ GPS/).filter({ visible: true }).first().innerText().catch(() => "")).match(/de ([\d.]+) GPS/) || [])[1]?.replace(/\./g, "") ?? -1)
    const kpis = async () => (await p.getByText(/movimiento/i).filter({ visible: true }).first().locator("xpath=ancestor::*[contains(., 'km')][1]").innerText().catch(() => "")).replace(/\s+/g, " ")
    const kpiAntes = await kpis()
    const total = await gps()
    const sin = (await boton.innerText()).trim()
    await boton.click()
    const panelFH = visible('[data-prueba="panel-fecha-hora"]')
    const horas = panelFH.locator('[data-prueba="hora"]')
    // El recorrido simulado va de 09:00 a 09:39:30 (un punto cada 30 s).
    await horas.nth(0).selectOption("09")
    await horas.nth(1).selectOption("09")
    await panelFH.locator('[data-prueba="minutos"]').nth(1).selectOption("20")
    await panelFH.locator('[data-prueba="fh-aplicar"]').click()
    await p.waitForTimeout(800)
    const con = (await visible('[data-prueba="boton-fecha-hora"]').innerText()).trim()
    const punto = await p.locator('[data-prueba="fecha-hora-punto"]').filter({ visible: true }).count()
    const n = await gps()
    const kpiDespues = await kpis()
    if (!kpiAntes || kpiAntes === kpiDespues) falla(`los KPI no cambian con la hora: «${kpiAntes}» → «${kpiDespues}»`)
    if (sin !== "Todo el período" || !/09:00–09:20$/.test(con) || !punto || !(n > 0 && n < total))
      falla(`hora: «${sin}» -> «${con}» (punto ${punto}) · la tabla pasó de ${total} a ${n} GPS`)
    await p.screenshot({ path: `/salida/ff-hora-${nombre}.png` })
    // KML: por «Exportar» o, si el panel es angosto, por «Más».
    const exportar = p.getByRole("button", { name: /^Exportar/ }).filter({ visible: true })
    if (await exportar.count()) await exportar.first().click()
    else await p.getByRole("button", { name: /^Más/ }).filter({ visible: true }).first().click()
    const opcion = p.locator('[data-prueba="exportar-kml"], button:has-text("Exportar KML")').filter({ visible: true }).first()
    const [bajada] = await Promise.all([p.waitForEvent("download", { timeout: 10000 }), opcion.click()])
    const kml = readFileSync(await bajada.path(), "utf8")
    if (!/\.kml$/.test(bajada.suggestedFilename()) || !/<kml xmlns/.test(kml) || !/<LineString>/.test(kml) || !/Inicio · /.test(kml)) falla(`kml: ${bajada.suggestedFilename()} · ${kml.slice(0, 120)}`)
    console.log(`  ${nombre.padEnd(9)} hora: «${con}» ${n}/${total} GPS · KML ${bajada.suggestedFilename()} (${(kml.match(/,0/g) || []).length} coordenadas)`)
  } catch (e) { falla(`itinerario: ${String(e.message).split("\n")[0]}`) }

  // ── f · Mantenciones: solo con planes ──
  try {
    await ir("mantenciones")
    const abrir = p.locator('[data-prueba="abrir-filtros-flota"]').filter({ visible: true })
    // maintenance-1: el boton «Filtros» solo donde el panel esta plegado (< 1.400 px).
    if (Boolean(await abrir.count()) !== (w < 1400)) falla(`planes: el botón Filtros ${await abrir.count() ? "se ve" : "no se ve"} a ${w} px`)
    if (await abrir.count()) await abrir.first().click()
    const filtros = visible('[data-prueba="filtros-flota"]')
    const cuenta = async (rotulo) => Number((await filtros.locator("fieldset button", { hasText: rotulo }).locator(".status-option-count").innerText()).replace(/\./g, ""))
    const todos = await cuenta("Todos")
    const sinConfigurar = await cuenta("Sin configurar")
    await filtros.locator('[data-prueba="solo-con-planes"] input').check()
    await p.waitForTimeout(400)
    const conPlanes = await cuenta("Todos")
    const guardado = await p.evaluate(() => localStorage.getItem("sinergy.mantenciones.soloConPlanes"))
    if (conPlanes !== todos - sinConfigurar || guardado !== "1") falla(`planes: ${todos} - ${sinConfigurar} sin configurar = ${conPlanes}? guardado ${guardado}`)
    await p.screenshot({ path: `/salida/ff-planes-${nombre}.png` })
    await filtros.locator('[data-prueba="solo-con-planes"] input').uncheck()
    console.log(`  ${nombre.padEnd(9)} planes: ${todos} vehículos, ${conPlanes} con planes`)
  } catch (e) { falla(`planes: ${String(e.message).split("\n")[0]}`) }

  // ── e · informes: filtrar los vehiculos por etiqueta ──
  try {
    await ir("informes")
    await p.locator("article").filter({ has: p.getByText("Kilometraje diario", { exact: true }) })
      .getByRole("button", { name: "Ejecutar" }).first().click()
    await p.waitForTimeout(1200)
    if (w < 768) await visible('[data-prueba="tarjeta-vehiculos"]').click()
    const sel = visible('[data-prueba="etiqueta-vehiculos"]')
    const opciones = await sel.locator("option").allInnerTexts()
    await sel.selectOption({ label: "Flota norte (1)" })
    await p.waitForTimeout(400)
    const filas = await p.locator('[data-prueba="fila-vehiculo"]').filter({ visible: true }).count()
    const boton = await p.getByRole("button", { name: /^(Generar|Listo)/ }).filter({ visible: true }).last().innerText()
    if (filas !== 1 || !opciones.includes("Todas las etiquetas")) falla(`etiqueta: ${opciones.join(", ")} · ${filas} filas`)
    await p.screenshot({ path: `/salida/ff-etiqueta-${nombre}.png` })
    console.log(`  ${nombre.padEnd(9)} etiqueta: «Flota norte» deja ${filas} vehículo · «${boton.replace(/\s+/g, " ")}»`)
  } catch (e) { falla(`etiqueta: ${String(e.message).split("\n")[0]}`) }

  if (errores.length) falla(errores.join(" | "))
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK funciones_flota")
